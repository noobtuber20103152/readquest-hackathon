import { translation } from "../ai/sarvam-translation";
import { env } from "../env";
import { ApiError } from "../errors";
import { normalize } from "../games/grounding";
import { spendDailyQuota } from "../http";
import { LANGUAGES } from "../languages";
import { chapterIdWithin, chapterRef, documentIdOf, documentRef, progressRef, translatedIdFor } from "../paths";
import { files, readJson, saveJson, storage } from "../storage";
import { enqueue, resumeIfStalled, type JobContext } from "./jobs";
import type { StoredChapter } from "./pipeline";
import { requireUnlocked } from "./progress";
import { setBookLanguage } from "./translations";

/** Saved on the chapter under `readings.{language}`. The text itself is in storage, and can be read while the rest is on its way. */
interface Reading {
  status: "working" | "ready" | "failed";
  progress: number;
  error: { message: string } | null;
}
const storedChapter = (uid: string, chapterId: string) => readJson<StoredChapter>(files.chapter(uid, documentIdOf(chapterId), chapterId));
const languageOf = (id: string) => id.slice(chapterIdWithin(id).length + 1);
const save = (uid: string, id: string, value: Reading) => chapterRef(uid, chapterIdWithin(id)).update({ [`readings.${languageOf(id)}`]: value });

/** PDFs break lines at the page edge; join them back into paragraphs. */
export const paragraphsOf = (text: string) => text.split(/\n{2,}/).map((p) => p.replace(/\n/g, " ").trim()).filter(Boolean);

interface Piece {
  text: string;
  /** True when it carries on the paragraph that the piece before it began. */
  continues: boolean;
}
/** Short paragraphs travel together. Groups stay small, so the page keeps its shape even if a translation runs them into one. */
const GROUP = 900;
export function piecesOf(text: string, maxChars: number): Piece[] {
  const pieces: Piece[] = [];
  let group = "";
  const push = () => {
    if (group) pieces.push({ text: group, continues: false });
    group = "";
  };
  for (const paragraph of paragraphsOf(text)) {
    if (group && group.length + paragraph.length + 1 > GROUP) push();
    if (paragraph.length <= maxChars) {
      group += (group ? "\n" : "") + paragraph;
      continue;
    }
    push();
    for (let rest = paragraph, continues = false; rest; continues = true) {
      const window = rest.slice(0, maxChars);
      const sentence = Math.max(...[". ", "! ", "? ", "। "].map((end) => window.lastIndexOf(end) + 1));
      const at = rest.length <= maxChars ? rest.length : sentence > 0 ? sentence : window.lastIndexOf(" ") > 0 ? window.lastIndexOf(" ") : maxChars;
      pieces.push({ text: rest.slice(0, at).trim(), continues });
      rest = rest.slice(at).trim();
    }
  }
  push();
  return pieces;
}
/** `starts` receives, for each piece, the paragraph it begins in. */
function joinPieces(pieces: Piece[], translated: string[], starts: number[] = []): string[] {
  const out: string[] = [];
  translated.forEach((t, i) => {
    starts.push(pieces[i]?.continues && out.length ? out.length - 1 : out.length);
    const [first, ...others] = t.split(/\n+/).map((p) => p.trim()).filter(Boolean);
    if (first && pieces[i]?.continues && out.length) out[out.length - 1] += ` ${first}`;
    else if (first) out.push(first);
    out.push(...others);
  });
  return out;
}

/** Finds the translated paragraph that says what an original one does. Exact when the translation kept its line breaks, and close when it didn't. */
export function sameParagraph(text: string, maxChars: number, translated: string[], paragraph: number): number {
  const pieces = piecesOf(text, maxChars);
  const [from, to]: [number[], number[]] = [[], []];
  const count = joinPieces(pieces, pieces.map((p) => p.text), from).length;
  const total = joinPieces(pieces, translated, to).length;
  const piece = Math.max(0, from.findLastIndex((start) => start <= paragraph));
  if (to[piece] === undefined) return Math.max(0, total - 1);
  const [length, translatedLength] = [(from[piece + 1] ?? count) - from[piece], (to[piece + 1] ?? total) - to[piece]];
  const within = paragraph - from[piece];
  return Math.min(total - 1, to[piece] + (length === translatedLength ? within : Math.floor((within / Math.max(1, length)) * translatedLength)));
}

const fileFor = (uid: string, chapterId: string, language: string) => files.translation(uid, documentIdOf(chapterId), `${translatedIdFor(chapterId, language)}-text`);
async function savedPieces(uid: string, chapterId: string, language: string) {
  const file = fileFor(uid, chapterId, language);
  return (await storage().size(file)) === null ? [] : readJson<string[]>(file);
}

export async function savedParagraphs(uid: string, chapterId: string, language: string) {
  const pieces = piecesOf((await storedChapter(uid, chapterId)).text, translation().maxChars);
  return joinPieces(pieces, await savedPieces(uid, chapterId, language));
}

/**
 * A chapter's paragraphs in another language, for reading and for the audiobook, so neither pays for the other's work again.
 * Each piece is saved as it arrives, so an interrupted run carries on and always gets the same wording.
 */
export async function translateText(uid: string, chapterId: string, language: string, checkpoint: () => void, report: (done: number) => Promise<unknown>) {
  const chapter = await storedChapter(uid, chapterId);
  const pieces = piecesOf(chapter.text, translation().maxChars);
  let done = await savedPieces(uid, chapterId, language);
  const fresh = done.length < pieces.length;
  while (done.length < pieces.length) {
    checkpoint();
    const next = await translation().translate(pieces[done.length].text, chapter.language, language);
    // The audiobook and the reader may be working on the same chapter, so keep whichever is further.
    const saved = await savedPieces(uid, chapterId, language);
    done = saved.length > done.length ? saved : [...done, next];
    await saveJson(fileFor(uid, chapterId, language), done);
    await report(done.length / pieces.length);
  }
  return { paragraphs: joinPieces(pieces, done), fresh };
}

/** Sets the language a whole book is read in. Each chapter is translated when the reader opens it. */
export async function setReadingLanguage(uid: string, chapterId: string, language: string) {
  const { chapter } = await requireUnlocked(uid, chapterId);
  const documentId = documentIdOf(chapterId);
  const original = (await documentRef(uid, documentId).get()).data()!.language as string;
  await setBookLanguage(uid, documentId, language);
  // Choosing a language again is how the reader retries it.
  if (language !== original && chapter.readings?.[language]?.status === "failed") await begin(uid, translatedIdFor(chapterId, language));
}
async function begin(uid: string, id: string): Promise<Reading> {
  const set = async (value: Reading) => (await save(uid, id, value), value);
  try {
    await spendDailyQuota(uid, "text-translations", env().TEXT_TRANSLATIONS_PER_DAY);
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    return set({ status: "failed", progress: 0, error: { message: e.message } });
  }
  const started = await set({ status: "working", progress: 0, error: null });
  await enqueue("text", uid, id);
  return started;
}

/** A chapter's text in the language its reader chose: all of it, or as much as is translated so far. */
export async function chapterText(uid: string, chapterId: string) {
  const { chapter, progress } = await requireUnlocked(uid, chapterId);
  const [stored, doc] = await Promise.all([storedChapter(uid, chapterId), documentRef(uid, documentIdOf(chapterId)).get()]);
  const original = stored.language;
  const language = (doc.data()!.readLanguage as string | null | undefined) ?? original;
  let reading: Reading = { status: "ready", progress: 100, error: null };
  let paragraphs = paragraphsOf(stored.text);
  if (language !== original) {
    const id = translatedIdFor(chapterId, language);
    reading = chapter.readings?.[language] ?? (await begin(uid, id));
    if (reading.status === "working") await resumeIfStalled("text", uid, id);
    paragraphs = joinPieces(piecesOf(stored.text, translation().maxChars), await savedPieces(uid, chapterId, language));
  }
  return {
    title: chapter.title as string, language, original, status: reading.status, progress: reading.progress, error: reading.error?.message ?? null, paragraphs,
    // Languages can split a chapter differently, so the place is kept as a share of it.
    paragraph: progress.readAt ? Math.min(Math.max(0, paragraphs.length - 1), Math.round((progress.readAt.paragraph / progress.readAt.of) * paragraphs.length)) : 0,
    languages: LANGUAGES.map((l) => ({ ...l, status: (l.code === original ? "ready" : (chapter.readings?.[l.code]?.status ?? "none")) as string }))
      .sort((a, b) => Number(b.code === original) - Number(a.code === original)),
  };
}

export async function saveReadingPlace(uid: string, chapterId: string, paragraph: number, of: number) {
  const { progress } = await requireUnlocked(uid, chapterId);
  // Turning back a page moves the place, but doesn't undo what was read.
  const readPercent = Math.max(progress.readPercent ?? 0, Math.round((Math.min(paragraph, of) / of) * 100));
  await progressRef(uid, chapterId).update({ readAt: { paragraph: Math.min(paragraph, of), of }, readPercent });
  return { ok: true };
}

type Quoted = Record<string, unknown> & { quote: string };
const quotedIn = (value: unknown): Quoted[] => {
  if (Array.isArray(value)) return value.flatMap(quotedIn);
  if (!value || typeof value !== "object") return [];
  return [...("quote" in value ? [value as Quoted] : []), ...Object.values(value).flatMap((v) => (v && typeof v === "object" ? quotedIn(v) : []))];
};
/** The paragraph sharing the most words with a passage. Null when hardly any match. */
function closest(paragraphs: string[], passage: string): number | null {
  const plain = paragraphs.map(normalize);
  const wanted = normalize(passage);
  if (!wanted) return null;
  const exact = plain.findIndex((p) => p.includes(wanted));
  if (exact >= 0) return exact;
  // Short words are in every paragraph, so they say nothing about where a passage is.
  const words = [...new Set(wanted.split(" "))].filter((w) => w.length > 3);
  const shared = plain.map((p) => words.filter((w) => ` ${p} `.includes(` ${w} `)).length);
  const best = Math.max(0, ...shared);
  return best >= Math.min(2, words.length) && best > 0 ? shared.indexOf(best) : null;
}
/**
 * Where in the chapter something comes from, as a paragraph of the text the reader sees: a passage that search found, or a question from a game.
 * Every question was made from a sentence of the book, so that sentence shows the way.
 */
export async function findParagraph(uid: string, chapterId: string, wanted: { passage?: string; prompt?: string; answer?: string }) {
  const { chapter } = await requireUnlocked(uid, chapterId);
  const documentId = documentIdOf(chapterId);
  const [stored, doc] = await Promise.all([storedChapter(uid, chapterId), documentRef(uid, documentId).get()]);
  const paragraphs = paragraphsOf(stored.text);
  let passage = wanted.passage;
  if (!passage) {
    const asked = [wanted.prompt, wanted.answer].map((v) => normalize(v ?? "")).filter(Boolean);
    const game = chapter.gameLanguage as string | null | undefined;
    const ids = [...(game && chapter.translations?.[game]?.status === "ready" ? [translatedIdFor(chapterId, game)] : []), chapterId];
    let best = 0;
    for (const id of ids) {
      for (const item of quotedIn(await readJson<unknown>(files.knowledge(uid, documentId, id)))) {
        const says = Object.values(item).filter((v) => typeof v === "string").map(normalize);
        const matches = asked.filter((a) => says.includes(a)).length;
        if (matches > best) [best, passage] = [matches, item.quote];
      }
    }
  }
  const found = closest(paragraphs, passage ?? `${wanted.prompt ?? ""} ${wanted.answer ?? ""}`);
  const language = (doc.data()!.readLanguage as string | null | undefined) ?? stored.language;
  if (found === null || language === stored.language) return { paragraph: found };
  return { paragraph: sameParagraph(stored.text, translation().maxChars, await savedPieces(uid, chapterId, language), found) };
}

export async function runTextJob({ uid, targetId: id, checkpoint, progressed }: JobContext) {
  await translateText(uid, chapterIdWithin(id), languageOf(id), checkpoint, async (done) => {
    await save(uid, id, { status: "working", progress: Math.round(done * 100), error: null });
    await progressed();
  });
  await save(uid, id, { status: "ready", progress: 100, error: null });
}
export const failText = (uid: string, id: string, error: { message: string }) => save(uid, id, { status: "failed", progress: 0, error: { message: error.message } });
