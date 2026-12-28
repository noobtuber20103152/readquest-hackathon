import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { llm } from "../ai/llm";
import { env } from "../env";
import { ProcessingError } from "../errors";
import { chunkText, detectChapters } from "../docs/chapters";
import { countWords, extractDocument, ScannedPdf, type ExtractedDocument, type FileType } from "../docs/extract";
import { SourceText } from "../games/grounding";
import { preferredFor } from "../languages";
import type { ChapterKnowledge } from "../games/knowledge";
import { GAME_TYPES, type GameType } from "../games/types";
import { chapterIdFor, chapterRef, chapters, documentIdOf, documentRef, gameIdFor, user } from "../paths";
import { files, readJson, saveJson, storage } from "../storage";
import { upsertChunks } from "../vectors";
import { buildAll, generateKnowledge } from "./content";
import type { JobContext } from "./jobs";
import { notify } from "./notifications";
import { openChapter } from "./progress";
import { readScan, startScan, type Scan } from "./scans";
import { clearTranslations } from "./translations";

export type ProcessingStatus =
  | "uploaded" | "queued" | "extracting" | "detecting_chapters" | "generating_content" | "generating_embeddings" | "completed" | "failed";
export interface StoredChapter {
  text: string;
  pages: { number: number; start: number }[];
  language: string;
}
const CONCURRENCY = 2;
export const MIN_GAMES = 4;

/** Every step saves its result first, so a retry or a new worker continues where the last one stopped. */
export async function runDocumentJob({ uid, targetId: documentId, checkpoint, progressed }: JobContext) {
  const ref = documentRef(uid, documentId);
  const doc = (await ref.get()).data();
  if (!doc) return;
  const report = (processingStatus: ProcessingStatus, processingProgress: number, extra = {}) =>
    ref.update({ processingStatus, processingProgress: Math.round(processingProgress), processingError: null, updatedAt: Timestamp.now(), ...extra });

  let extracted: ExtractedDocument | null = null;
  if (!doc.extractedAt) {
    await report("extracting", 5);
    const readOriginal = () => storage().read(doc.storagePath).catch(() => {
      throw new ProcessingError("file_missing", "The uploaded file could not be read. Upload it again.", false);
    });
    let scan = doc.scan as Scan | null | undefined;
    if (!scan) {
      const data = await readOriginal();
      try {
        extracted = await extractDocument(data, doc.fileType as FileType);
      } catch (e) {
        if (!(e instanceof ScannedPdf)) throw e;
        scan = await startScan(uid, documentId, data, e.pageCount, doc);
      }
    }
    if (scan) extracted = await readScan(uid, documentId, scan, checkpoint, (done) => report("extracting", 5 + done * 9));
    if (!extracted) return;
    await saveJson(files.extracted(uid, documentId), extracted);
    await report("extracting", 15, {
      extractedAt: Timestamp.now(), language: extracted.language, totalPages: extracted.paged ? extracted.pages.length : null, wordCount: countWords(extracted.text),
      ...(extracted.title && { title: extracted.title.slice(0, 160) }),
    });
    checkpoint();
  }

  if (!doc.totalChapters) {
    await report("detecting_chapters", 18);
    extracted ??= await readJson<ExtractedDocument>(files.extracted(uid, documentId));
    const found = await detectChapters(extracted, (pages) => llm().detectChapters(pages));
    if (found.length > env().MAX_CHAPTERS) {
      throw new ProcessingError("too_many_chapters", `This document has ${found.length} chapters. The limit is ${env().MAX_CHAPTERS}. Split it into smaller files.`, false);
    }
    // A new book starts in the language its reader chose for the app.
    const preferred = preferredFor((await user(uid).get()).data()?.language, extracted.language);
    for (const [i, c] of found.entries()) {
      const id = chapterIdFor(documentId, i + 1);
      const stored: StoredChapter = { text: c.text, pages: c.pages, language: extracted.language };
      await saveJson(files.chapter(uid, documentId, id), stored);
      const words = countWords(c.text);
      await chapters(uid, documentId).doc(id).set({
        gameLanguage: preferred,
        chapterId: id, documentId, chapterNumber: i + 1, title: c.title, untitled: c.untitled, summary: null,
        startPage: extracted.paged ? c.startPage : null, endPage: extracted.paged ? c.endPage : null,
        wordCount: words, estimatedReadingTime: Math.max(1, Math.round(words / 220)), keyConcepts: [], games: {},
        processingStatus: "pending", embedded: false, audiobookStatus: "none", createdAt: Timestamp.now(),
      });
    }
    await report("generating_content", 22, { totalChapters: found.length, completedChapters: 0, readLanguage: preferred });
    checkpoint();
  }

  const all = (await chapters(uid, documentId).orderBy("chapterNumber").get()).docs;
  const pending = all.filter((d) => d.data().processingStatus !== "ready");
  let ready = all.length - pending.length;
  const making = new Map<number, number>(); // Chapter number to how much of it is done, from 0 to 1.
  let saving: Promise<unknown> = Promise.resolve();
  /** Saves one at a time, so an older number never lands on top of a newer one. A missed update doesn't matter. */
  const showProgress = () => {
    const partly = [...making.values()].reduce((a, b) => a + b, 0);
    const percent = 22 + ((ready + partly) / all.length) * 60;
    const chaptersInProgress = [...making].sort(([a], [b]) => a - b).map(([chapterNumber, done]) => ({ chapterNumber, percent: Math.round(done * 100) }));
    const chaptersReady = ready;
    return (saving = saving.then(() => report("generating_content", percent, { readyChapters: chaptersReady, chaptersInProgress })).catch(() => {}));
  };
  /** The first chapter opens while the rest are being made. A later one opens if the reader has already finished the one before it. */
  const open = async (number: number) => {
    if (!(await openChapter(uid, documentId, number)) || number > 1) return;
    const title = ((await ref.get()).data()?.title as string | undefined) ?? "Your book";
    await notify(uid, { title: "Your book is ready", body: `Chapter 1 of ${title} is open.`, documentId });
  };
  const failures: unknown[] = [];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    for (let next = pending.shift(); next && !failures.length; next = pending.shift()) {
      try {
        checkpoint();
        const number = next.data().chapterNumber as number;
        making.set(number, 0);
        void showProgress();
        await generateChapter(uid, next.id, false, (done) => {
          making.set(number, done);
          void showProgress();
        });
        await open(number);
        making.delete(number);
        ready++;
        await progressed();
        await showProgress();
      } catch (e) {
        failures.push(e); // Let the other worker finish and save its chapter before stopping.
      }
    }
  }));
  await saving;
  if (failures.length) throw failures[0];

  await report("generating_embeddings", 84, { chaptersInProgress: [] });
  for (const [i, d] of all.entries()) {
    if ((await d.ref.get()).data()?.embedded) continue;
    checkpoint();
    await embedChapter(uid, d.id);
    await report("generating_embeddings", 84 + ((i + 1) / all.length) * 14);
  }

  await open(1); // In case an earlier run stopped between making a chapter and opening it.
  if (!doc.processedAt) await user(uid).set({ stats: { booksUploaded: FieldValue.increment(1) } }, { merge: true });
  await report("completed", 100, { processedAt: Timestamp.now() });
}

export async function generateChapter(uid: string, chapterId: string, topUp = false, onProgress?: (done: number) => void) {
  const documentId = documentIdOf(chapterId);
  const ref = chapterRef(uid, chapterId);
  const chapter = (await ref.get()).data();
  if (!chapter) return;
  const stored = await readJson<StoredChapter>(files.chapter(uid, documentId, chapterId));
  const existing = topUp ? await readJson<ChapterKnowledge>(files.knowledge(uid, documentId, chapterId)) : undefined;
  const { knowledge, title } = await generateKnowledge({ title: chapter.title, ...stored }, existing, onProgress);
  const games = buildAll(knowledge, chapterId);
  if (Object.keys(games).length < MIN_GAMES) {
    throw new ProcessingError("content_unusable", `Not enough could be learned from "${chapter.title}" to build its games. Try again.`);
  }
  await saveJson(files.knowledge(uid, documentId, chapterId), knowledge);
  const batch = ref.firestore.batch();
  // Topping up adds what is missing and leaves games that already work alone.
  const kept = (type: GameType) => topUp && chapter.games?.[type] === "ready";
  for (const type of GAME_TYPES) {
    if (kept(type)) continue;
    const content = games[type];
    // Stored as a string because Firestore cannot hold nested arrays.
    batch.set(ref.collection("games").doc(gameIdFor(chapterId, type)), {
      gameType: type, chapterId, documentId, status: content ? "ready" : "unavailable", gameContent: content ? JSON.stringify(content) : null,
      difficulty: "mixed", generationVersion: 1, createdAt: Timestamp.now(),
    });
  }
  batch.update(ref, {
    ...(chapter.untitled && title && { title }),
    summary: knowledge.summary,
    keyConcepts: knowledge.concepts.map(({ name, explanation, page }) => ({ name, explanation, page: chapter.startPage ? page : null })),
    games: Object.fromEntries(GAME_TYPES.map((t) => [t, kept(t) || games[t] ? "ready" : "unavailable"])),
    processingStatus: "ready",
  });
  await batch.commit();
}

export async function embedChapter(uid: string, chapterId: string) {
  const documentId = documentIdOf(chapterId);
  const ref = chapterRef(uid, chapterId);
  const title = (await ref.get()).data()?.title as string;
  const stored = await readJson<StoredChapter>(files.chapter(uid, documentId, chapterId));
  const source = new SourceText("", stored.pages);
  await upsertChunks(chunkText(stored.text).map((c, i) => ({
    userId: uid, documentId, chapterId, chunkId: `${chapterId}-k${String(i + 1).padStart(4, "0")}`, pageNumber: source.pageAt(c.start), sectionTitle: title, language: stored.language, text: c.text,
  })));
  await ref.update({ embedded: true });
}

export const runGamesJob = async ({ uid, targetId }: JobContext) => {
  try {
    await generateChapter(uid, targetId, true);
    await clearTranslations(uid, targetId);
  } finally {
    await chapterRef(uid, targetId).update({ regenerating: false }).catch(() => {});
  }
};

export const failDocument = (uid: string, documentId: string, error: { code: string; message: string; retryable: boolean }) =>
  documentRef(uid, documentId).update({ processingStatus: "failed", processingError: error, updatedAt: Timestamp.now() });
