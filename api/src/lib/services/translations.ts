import { Timestamp } from "firebase-admin/firestore";
import { llm } from "../ai/llm";
import { env } from "../env";
import { ApiError, notFound, ProcessingError } from "../errors";
import { buildGame } from "../games/build";
import type { ChapterKnowledge } from "../games/knowledge";
import { scriptOf } from "../games/letters";
import { assemble, batchesOf, forTranslation, localisedItem, type Batch } from "../games/localised";
import { GAME_TYPES, type GameType } from "../games/types";
import { spendDailyQuota } from "../http";
import { LANGUAGES } from "../languages";
import { chapterIdWithin, chapterRef, chapters, documentIdOf, documentRef, translatedIdFor } from "../paths";
import { files, readJson, saveJson, storage } from "../storage";
import { tolerate } from "./content";
import { enqueue, resumeIfStalled, type JobContext } from "./jobs";
import { MIN_GAMES } from "./pipeline";
import { requireUnlocked } from "./progress";

/** Saved on the chapter under `translations.{language}`. */
export interface Translation {
  status: "working" | "ready" | "failed";
  progress: number;
  title: string | null;
  games: Partial<Record<GameType, "ready" | "unavailable">>;
  error: { message: string } | null;
}
type Finished = Record<string, Batch["items"]>;

const CONCURRENCY = 3;
const ATTEMPTS = 2;
export const nameOf = (language: string) => LANGUAGES.find((l) => l.code === language)!.name;
const languageOf = (id: string) => id.slice(chapterIdWithin(id).length + 1);
const partsFile = (uid: string, id: string) => files.translation(uid, documentIdOf(chapterIdWithin(id)), `${id}-games`);
const save = (uid: string, chapterId: string, language: string, value: Translation) => chapterRef(uid, chapterId).update({ [`translations.${language}`]: value });

/** Sets the one language a whole book is read, heard and played in. Each chapter is translated when the reader gets to it. */
export async function setBookLanguage(uid: string, documentId: string, language: string) {
  const ref = documentRef(uid, documentId);
  const doc = (await ref.get()).data();
  if (!doc) throw notFound("That document");
  const wanted = language === doc.language ? null : language;
  const batch = ref.firestore.batch();
  batch.update(ref, { readLanguage: wanted });
  for (const c of (await chapters(uid, documentId).get()).docs) batch.update(c.ref, { gameLanguage: wanted });
  await batch.commit();
}
export async function setGameLanguage(uid: string, chapterId: string, language: string) {
  await requireUnlocked(uid, chapterId);
  await setBookLanguage(uid, documentIdOf(chapterId), language);
}

/** Makes sure a chapter's games are ready, or on their way, in the language its reader chose. */
export async function ensureTranslated(uid: string, chapterId: string, retry = false) {
  const chapter = (await chapterRef(uid, chapterId).get()).data();
  const language = chapter?.gameLanguage as string | null | undefined;
  // While games are being added, the material is about to change.
  if (!chapter || !language || chapter.regenerating) return;
  const id = translatedIdFor(chapterId, language);
  const now = chapter.translations?.[language] as Translation | undefined;
  if (now?.status === "working") return resumeIfStalled("translation", uid, id);
  if (now && !retry) return;
  try {
    await spendDailyQuota(uid, "game-translations", env().GAME_TRANSLATIONS_PER_DAY);
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    return void (await save(uid, chapterId, language, { status: "failed", progress: 0, title: null, games: {}, error: { message: e.message } }));
  }
  await save(uid, chapterId, language, { status: "working", progress: 0, title: null, games: {}, error: null });
  await enqueue("translation", uid, id);
}

export async function runTranslationJob({ uid, targetId: id, checkpoint, progressed }: JobContext) {
  const chapterId = chapterIdWithin(id);
  const language = languageOf(id);
  const documentId = documentIdOf(chapterId);
  const chapter = (await chapterRef(uid, chapterId).get()).data();
  if (!chapter) return;
  const batches = batchesOf(chapter.title, await readJson<ChapterKnowledge>(files.knowledge(uid, documentId, chapterId)));
  // Each finished batch is saved, so an interrupted run carries on and a retry repeats only what fell short.
  const file = partsFile(uid, id);
  const done: Finished = (await storage().size(file)) === null ? {} : await readJson<Finished>(file);
  const pending = batches.filter((b) => (done[b.id]?.length ?? 0) < b.items.length);
  let saving: Promise<unknown> = Promise.resolve();
  const failures: unknown[] = [];
  const left = { count: pending.length };
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    for (let next = pending.shift(); next && !failures.length; next = pending.shift()) {
      const batch = next;
      try {
        checkpoint();
        const items = await rewrite(batch, language);
        if (items.length >= (done[batch.id]?.length ?? 0)) done[batch.id] = items;
        const progress = Math.round((1 - --left.count / batches.length) * 95);
        // One at a time, so an older copy never lands on top of a newer one.
        await (saving = saving.then(async () => {
          await saveJson(file, done);
          await save(uid, chapterId, language, { status: "working", progress, title: null, games: {}, error: null });
        }));
        await progressed();
      } catch (e) {
        failures.push(e); // Let the other requests finish and save before stopping.
      }
    }
  }));
  await saving.catch(() => {});
  if (failures.length) throw failures[0];

  const { title, knowledge } = assemble(batches.map((b) => ({ kind: b.kind, items: done[b.id] ?? [] })));
  const games = Object.fromEntries(GAME_TYPES.map((t) => [t, buildGame(t, knowledge, id, 0, language) ? "ready" : "unavailable"])) as Record<GameType, "ready" | "unavailable">;
  if (Object.values(games).filter((g) => g === "ready").length < MIN_GAMES) {
    throw new ProcessingError("content_unusable", `The games couldn't be made in ${nameOf(language)} this time. Try again.`);
  }
  await saveJson(files.knowledge(uid, documentId, id), knowledge);
  await save(uid, chapterId, language, { status: "ready", progress: 100, title, games, error: null });
}

/** Items that come back wrong are asked for once more, then left out. The other items still make the games. */
async function rewrite(batch: Batch, language: string) {
  const got = new Map<number, Batch["items"][number]>();
  for (let attempt = 0; attempt < ATTEMPTS && got.size < batch.items.length; attempt++) {
    const missing = batch.items.flatMap((item, i) => (got.has(i) ? [] : [{ n: i + 1, ...forTranslation(batch.kind, item) }]));
    const reply = await llm().localise(batch.kind, missing, { name: nameOf(language), script: scriptOf(language) ?? null }).catch((e) => (tolerate(e), { items: [] }));
    for (const raw of Array.isArray(reply.items) ? reply.items : []) {
      const i = Number(raw?.n) - 1;
      const item = batch.items[i] && !got.has(i) ? localisedItem(batch.kind, batch.items[i], raw, language) : null;
      if (item) got.set(i, item);
    }
  }
  return [...got].sort(([a], [b]) => a - b).map(([, item]) => item) as Batch["items"];
}

export const failTranslation = (uid: string, id: string, error: { message: string }) =>
  save(uid, chapterIdWithin(id), languageOf(id), { status: "failed", progress: 0, title: null, games: {}, error: { message: error.message } });

/** New material makes every translation out of date. The chosen one is made again when the chapter is next opened. */
export async function clearTranslations(uid: string, chapterId: string) {
  const { translations } = (await chapterRef(uid, chapterId).get()).data()!;
  if (!translations) return;
  await Promise.all(Object.keys(translations).map((l) => storage().deletePrefix(partsFile(uid, translatedIdFor(chapterId, l)))));
  await chapterRef(uid, chapterId).update({ translations: {}, updatedAt: Timestamp.now() });
}
