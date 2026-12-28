import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { ApiError, notFound } from "../errors";
import { db } from "../firebase";
import { XP } from "../games/rewards";
import { GAME_TYPES, type GameType } from "../games/types";
import { chapterIdFor, chapterRef, chapters, documentRef, progressRef, user } from "../paths";

export type ChapterStatus = "locked" | "unlocked" | "in_progress" | "completed";
/** The chapter's games in the language its reader chose, once those are ready, and otherwise in the book's own. */
export const gamesOf = (chapter: FirebaseFirestore.DocumentData): Partial<Record<GameType, "ready" | "unavailable">> => {
  const chosen = chapter.gameLanguage ? chapter.translations?.[chapter.gameLanguage] : null;
  return (chosen?.status === "ready" ? chosen.games : chapter.games) ?? {};
};
export const availableGames = (chapter: FirebaseFirestore.DocumentData): GameType[] => GAME_TYPES.filter((t) => gamesOf(chapter)[t] === "ready");

/** Wins that finish a chapter and open the next one. The games left over are for stars. */
const WINS_TO_FINISH = 5;
export const winsNeeded = (available: number) => Math.min(WINS_TO_FINISH, available);
/** How far a reader is through a chapter. A game that is no longer available still counts if it was won. */
export const percentDone = (wins: number, available: number) => Math.min(100, Math.round((wins / Math.max(1, winsNeeded(available))) * 100));

export const newProgress = (documentId: string, chapterId: string) => ({
  documentId, chapterId, completedGameTypes: [], perfectGameTypes: [], totalGamesCompleted: 0, chapterStatus: "unlocked", completionPercentage: 0, updatedAt: Timestamp.now(),
});
/** Opens a chapter whose games have just been made, if the reader has already earned it. True when this call opened it. */
export async function openChapter(uid: string, documentId: string, chapterNumber: number): Promise<boolean> {
  const id = chapterIdFor(documentId, chapterNumber);
  const ref = documentRef(uid, documentId);
  return db().runTransaction(async (tx) => {
    const before = chapterNumber > 1 ? chapterIdFor(documentId, chapterNumber - 1) : null;
    const [doc, own, previous] = await Promise.all([tx.get(ref), tx.get(progressRef(uid, id)), before ? tx.get(progressRef(uid, before)) : null]);
    if (!doc.exists || own.exists || (previous && previous.data()?.chapterStatus !== "completed")) return false;
    tx.set(progressRef(uid, id), newProgress(documentId, id));
    const current = doc.data()!.currentChapterId ?? null;
    if (current === before) tx.update(ref, { currentChapterId: id });
    return true;
  });
}

/** Chapters used to need every game. Finishes one that has enough wins under the rule above. */
async function finishEarned(uid: string, documentId: string, chapterId: string) {
  const finished = await db().runTransaction(async (tx) => {
    const [chapter, progress, me] = await tx.getAll(chapterRef(uid, chapterId), progressRef(uid, chapterId), user(uid));
    const p = progress.data();
    if (!p || p.chapterStatus === "completed" || p.completedGameTypes.length < winsNeeded(availableGames(chapter.data()!).length)) return null;
    tx.update(progress.ref, { chapterStatus: "completed", completionPercentage: 100, updatedAt: Timestamp.now() });
    tx.set(me.ref, { totalXP: FieldValue.increment(XP.chapter), stats: { chaptersCompleted: FieldValue.increment(1) } }, { merge: true });
    tx.update(documentRef(uid, documentId), { completedChapters: FieldValue.increment(1) });
    return chapter.data()!.chapterNumber as number;
  });
  if (finished === null) return;
  const next = (await chapterRef(uid, chapterIdFor(documentId, finished + 1)).get()).data();
  if (next?.processingStatus === "ready") await openChapter(uid, documentId, finished + 1);
}

/** Loads a chapter's progress, refusing if the chapter is still locked. */
export async function requireUnlocked(uid: string, chapterId: string) {
  const [chapter, progress] = await Promise.all([chapterRef(uid, chapterId).get(), progressRef(uid, chapterId).get()]);
  if (!chapter.exists) throw notFound("That chapter");
  if (!progress.exists) throw new ApiError(403, "chapter_locked", "Win a few more games in the chapter before this one to open it.");
  return { chapter: chapter.data()!, progress: progress.data()! };
}

export async function chapterList(uid: string, documentId: string) {
  const load = () => user(uid).collection("chapterProgress").where("documentId", "==", documentId).get();
  const [doc, list, saved] = await Promise.all([documentRef(uid, documentId).get(), chapters(uid, documentId).orderBy("chapterNumber").get(), load()]);
  if (!doc.exists) throw notFound("That document");
  const games = new Map(list.docs.map((d) => [d.id, availableGames(d.data()).length]));
  const earned = saved.docs.filter((d) => d.data().chapterStatus !== "completed" && games.get(d.id) && d.data().completedGameTypes.length >= winsNeeded(games.get(d.id)!));
  for (const d of earned) await finishEarned(uid, documentId, d.id);
  const byId = new Map((earned.length ? await load() : saved).docs.map((d) => [d.id, d.data()]));
  return list.docs.map((d) => {
    const c = d.data();
    const p = byId.get(d.id);
    return {
      id: d.id, documentId, chapterNumber: c.chapterNumber, title: c.title, startPage: c.startPage, endPage: c.endPage,
      estimatedReadingTime: c.estimatedReadingTime, processingStatus: c.processingStatus, audiobookStatus: c.audiobookStatus,
      status: (p?.chapterStatus ?? "locked") as ChapterStatus,
      completedGames: (p?.completedGameTypes ?? []) as GameType[],
      totalGames: games.get(d.id) || GAME_TYPES.length, gamesNeeded: winsNeeded(games.get(d.id) || GAME_TYPES.length),
      completionPercentage: p?.chapterStatus === "completed" ? 100 : percentDone(p?.completedGameTypes.length ?? 0, games.get(d.id) || GAME_TYPES.length),
      stars: starsFor(p, availableGames(c)),
    };
  });
}
/** One star for finishing, two for winning every game, three for winning them all perfectly. */
export function starsFor(p: FirebaseFirestore.DocumentData | undefined, available: GameType[]) {
  if (p?.chapterStatus !== "completed") return 0;
  const all = (won: GameType[]) => available.every((t) => won.includes(t));
  return all(p.perfectGameTypes) ? 3 : all(p.completedGameTypes) ? 2 : 1;
}
