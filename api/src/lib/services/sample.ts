import { createHash } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { after } from "next/server";
import { countWords } from "../docs/extract";
import type { ChapterKnowledge } from "../games/knowledge";
import { GAME_TYPES } from "../games/types";
import { preferredFor } from "../languages";
import { chapterIdFor, chapterRef, documentRef, gameIdFor, progressRef, user } from "../paths";
import book from "../sample/bee-year.json";
import { files, saveJson } from "../storage";
import { buildAll } from "./content";
import { embedChapter, type StoredChapter } from "./pipeline";
import { newProgress } from "./progress";

/** The same for every request a reader makes, so adding it twice changes nothing. */
const sampleIdFor = (uid: string) => `d${createHash("sha256").update(`sample:${uid}`).digest("hex").slice(0, 20)}`;

/** Gives a reader a finished two-chapter book to try. Its games were made beforehand, so nothing is asked of the AI. */
export async function addSampleBook(uid: string) {
  const documentId = sampleIdFor(uid);
  const ref = documentRef(uid, documentId);
  const now = Timestamp.now();
  if (!(await ref.get()).exists) {
    const wanted = preferredFor((await user(uid).get()).data()?.language, book.language);
    const chapters = book.chapters.map((c, i) => {
      const id = chapterIdFor(documentId, i + 1);
      return { id, number: i + 1, title: c.title, stored: c.chapter as StoredChapter, knowledge: c.knowledge as ChapterKnowledge, games: buildAll(c.knowledge as ChapterKnowledge, id) };
    });
    await Promise.all(chapters.flatMap((c) => [saveJson(files.chapter(uid, documentId, c.id), c.stored), saveJson(files.knowledge(uid, documentId, c.id), c.knowledge)]));
    const batch = ref.firestore.batch();
    for (const c of chapters) {
      const words = countWords(c.stored.text);
      batch.set(chapterRef(uid, c.id), {
        chapterId: c.id, documentId, chapterNumber: c.number, title: c.title, untitled: false, summary: c.knowledge.summary, startPage: null, endPage: null,
        wordCount: words, estimatedReadingTime: Math.max(1, Math.round(words / 220)), keyConcepts: c.knowledge.concepts.map(({ name, explanation }) => ({ name, explanation, page: null })),
        games: Object.fromEntries(GAME_TYPES.map((t) => [t, c.games[t] ? "ready" : "unavailable"])), gameLanguage: wanted, processingStatus: "ready", embedded: false, audiobookStatus: "none", createdAt: now,
      });
      for (const type of GAME_TYPES) {
        batch.set(chapterRef(uid, c.id).collection("games").doc(gameIdFor(c.id, type)), {
          gameType: type, chapterId: c.id, documentId, status: c.games[type] ? "ready" : "unavailable", gameContent: c.games[type] ? JSON.stringify(c.games[type]) : null, difficulty: "mixed", generationVersion: 1, createdAt: now,
        });
      }
    }
    batch.set(progressRef(uid, chapters[0].id), newProgress(documentId, chapters[0].id));
    batch.set(ref, {
      title: book.title, originalFileName: `${book.title}.txt`, fileType: "txt", storagePath: files.original(uid, documentId, "txt"), fileSize: 0, sample: true, language: book.language, readLanguage: wanted, scanLanguage: null,
      totalPages: null, wordCount: chapters.reduce((sum, c) => sum + countWords(c.stored.text), 0), totalChapters: chapters.length, completedChapters: 0, readyChapters: chapters.length, currentChapterId: chapters[0].id,
      processingStatus: "completed", processingProgress: 100, processingError: null, extractedAt: now, processedAt: now, createdAt: now, updatedAt: now, lastOpenedAt: now,
    });
    await batch.commit();
    // Only search needs this, so nobody waits for it.
    after(async () => {
      for (const c of chapters) await embedChapter(uid, c.id).catch(() => {});
    });
  }
  await user(uid).update({ sampleBook: "added" });
  return { documentId };
}

/** New accounts get the sample book the first time Home opens. Removing it is final. */
export async function giveSampleBook(uid: string) {
  try {
    if ((await user(uid).get()).data()?.sampleBook === "wanted") await addSampleBook(uid);
  } catch (e) {
    console.error("Sample book not added:", e instanceof Error ? e.message.slice(0, 200) : "unknown");
  }
}
