import { notFound } from "../errors";
import type { ChapterKnowledge } from "../games/knowledge";
import { GAME_TYPES, type GameType } from "../games/types";
import { LANGUAGES } from "../languages";
import { chapterRef, documentRef, gameIdFor, progressRef, translatedIdFor } from "../paths";
import { files, readJson } from "../storage";
import { gamesOf, type ChapterStatus } from "./progress";
import { ensureTranslated, type Translation } from "./translations";

export async function chapterDetail(uid: string, chapterId: string) {
  const p = (await progressRef(uid, chapterId).get()).data();
  if (p) await ensureTranslated(uid, chapterId);
  const c = (await chapterRef(uid, chapterId).get()).data();
  if (!c) throw notFound("That chapter");
  const original = (await documentRef(uid, c.documentId).get()).data()!.language as string;
  const done: GameType[] = p?.completedGameTypes ?? [];
  const translations = (c.translations ?? {}) as Record<string, Translation | undefined>;
  const current = (c.gameLanguage as string | null | undefined) ?? original;
  const chosen = current === original ? undefined : translations[current];
  const rewritten = p && chosen?.status === "ready" ? await readJson<ChapterKnowledge>(files.knowledge(uid, c.documentId, translatedIdFor(chapterId, current))) : null;
  const games = gamesOf(c);
  return {
    id: chapterId, documentId: c.documentId, chapterNumber: c.chapterNumber, title: (rewritten && chosen?.title) || c.title, startPage: c.startPage, endPage: c.endPage,
    estimatedReadingTime: c.estimatedReadingTime, processingStatus: c.processingStatus, audiobookStatus: c.audiobookStatus, regenerating: !!c.regenerating,
    status: (p?.chapterStatus ?? "locked") as ChapterStatus, completionPercentage: p?.completionPercentage ?? 0,
    // A locked chapter shows its title only.
    summary: p ? rewritten?.summary || c.summary : null,
    keyConcepts: !p ? [] : rewritten?.concepts.length ? rewritten.concepts.map(({ name, explanation, page }) => ({ name, explanation, page: c.startPage ? page : null })) : c.keyConcepts,
    language: {
      original, current, status: current === original ? "ready" : (chosen?.status ?? "working"), progress: chosen?.progress ?? 0, error: chosen?.error?.message ?? null,
      languages: LANGUAGES.map((l) => ({ ...l, status: l.code === original ? "ready" : (translations[l.code]?.status ?? "none") }))
        .sort((a, b) => Number(b.code === original) - Number(a.code === original)),
    },
    games: GAME_TYPES.map((type) => ({
      // A game the book itself doesn't have yet can still be added, whatever language is chosen.
      id: gameIdFor(chapterId, type), type, status: c.games?.[type] ? (games[type] ?? "unavailable") : "pending", completed: done.includes(type), perfect: !!p?.perfectGameTypes.includes(type),
    })),
  };
}
