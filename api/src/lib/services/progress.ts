import { ApiError, notFound } from "../errors";
import { GAME_TYPES, type GameType } from "../games/types";
import { chapterRef, chapters, documentRef, gameIdFor, progressRef, user } from "../paths";

export type ChapterStatus = "locked" | "unlocked" | "in_progress" | "completed";
export const availableGames = (chapter: FirebaseFirestore.DocumentData): GameType[] => GAME_TYPES.filter((t) => chapter.games?.[t] === "ready");

/** Loads a chapter's progress, refusing if the chapter is still locked. */
export async function requireUnlocked(uid: string, chapterId: string) {
  const [chapter, progress] = await Promise.all([chapterRef(uid, chapterId).get(), progressRef(uid, chapterId).get()]);
  if (!chapter.exists) throw notFound("That chapter");
  if (!progress.exists) throw new ApiError(403, "chapter_locked", "Finish the previous chapter to unlock this one.");
  return { chapter: chapter.data()!, progress: progress.data()! };
}

export async function chapterList(uid: string, documentId: string) {
  const [doc, list, progress] = await Promise.all([
    documentRef(uid, documentId).get(),
    chapters(uid, documentId).orderBy("chapterNumber").get(),
    user(uid).collection("chapterProgress").where("documentId", "==", documentId).get(),
  ]);
  if (!doc.exists) throw notFound("That document");
  const byId = new Map(progress.docs.map((d) => [d.id, d.data()]));
  return list.docs.map((d) => {
    const c = d.data();
    const p = byId.get(d.id);
    return {
      id: d.id, documentId, chapterNumber: c.chapterNumber, title: c.title, startPage: c.startPage, endPage: c.endPage,
      estimatedReadingTime: c.estimatedReadingTime, processingStatus: c.processingStatus, audiobookStatus: c.audiobookStatus,
      status: (p?.chapterStatus ?? "locked") as ChapterStatus,
      completedGames: (p?.completedGameTypes ?? []) as GameType[],
      totalGames: availableGames(c).length || GAME_TYPES.length,
      completionPercentage: (p?.completionPercentage ?? 0) as number,
      stars: starsFor(p, availableGames(c).length),
    };
  });
}
/** One star for finishing, two with half the games perfect, three with all of them perfect. */
function starsFor(p: FirebaseFirestore.DocumentData | undefined, total: number) {
  if (p?.chapterStatus !== "completed") return 0;
  const perfect = p.perfectGameTypes.length;
  return perfect >= total ? 3 : perfect * 2 >= total ? 2 : 1;
}

export async function chapterDetail(uid: string, chapterId: string) {
  const [snap, progressSnap] = await Promise.all([chapterRef(uid, chapterId).get(), progressRef(uid, chapterId).get()]);
  if (!snap.exists) throw notFound("That chapter");
  const c = snap.data()!;
  const p = progressSnap.data();
  const done: GameType[] = p?.completedGameTypes ?? [];
  return {
    id: chapterId, documentId: c.documentId, chapterNumber: c.chapterNumber, title: c.title, startPage: c.startPage, endPage: c.endPage,
    estimatedReadingTime: c.estimatedReadingTime, processingStatus: c.processingStatus, audiobookStatus: c.audiobookStatus, regenerating: !!c.regenerating,
    status: (p?.chapterStatus ?? "locked") as ChapterStatus, completionPercentage: p?.completionPercentage ?? 0,
    // A locked chapter shows its title only.
    summary: p ? c.summary : null, keyConcepts: p ? c.keyConcepts : [],
    games: GAME_TYPES.map((type) => ({
      id: gameIdFor(chapterId, type), type, status: c.games?.[type] ?? "pending", completed: done.includes(type), perfect: !!p?.perfectGameTypes.includes(type),
    })),
  };
}
