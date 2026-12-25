import type { GameResult } from "./types";

export const XP = { game: 20, perfect: 15, noHints: 10, chapter: 100, book: 250 } as const;

/** XP for a game's first win in a chapter. Losses and replays earn nothing, so XP cannot be farmed. */
export function gameXP(result: GameResult, firstWin: boolean) {
  if (!result.won || !firstWin) return [];
  return [
    { label: "Game complete", xp: XP.game },
    ...(result.bonusXP ? [{ label: "Correct answers", xp: result.bonusXP }] : []),
    ...(result.perfect ? [{ label: "Perfect score", xp: XP.perfect }] : []),
    ...(result.hintsUsed === 0 ? [{ label: "No hints", xp: XP.noHints }] : []),
  ];
}
/** Level n starts at 50·n·(n−1) XP: 0, 100, 300, 600, 1000… */
export const levelStart = (level: number) => 50 * level * (level - 1);
export const levelFor = (xp: number) => Math.floor((1 + Math.sqrt(1 + (4 * Math.max(0, xp)) / 50)) / 2);

export function nextStreak(streak: number, lastDay: string | null, today: string) {
  if (lastDay === today) return streak;
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  return lastDay === yesterday ? streak + 1 : 1;
}

export interface Totals {
  gamesWon: number;
  chaptersCompleted: number;
  perfectChapters: number;
  booksCompleted: number;
  won: Record<string, number>;
}
export const ACHIEVEMENTS: { id: string; title: string; description: string; earned: (t: Totals) => boolean }[] = [
  { id: "first-adventure", title: "First Adventure", description: "Complete your first game", earned: (t) => t.gamesWon >= 1 },
  { id: "book-explorer", title: "Book Explorer", description: "Complete your first chapter", earned: (t) => t.chaptersCompleted >= 1 },
  { id: "word-master", title: "Word Master", description: "Win 10 Wordle games", earned: (t) => (t.won.wordle ?? 0) >= 10 },
  { id: "memory-champion", title: "Memory Champion", description: "Complete 10 Memory Match games", earned: (t) => (t.won.memory ?? 0) >= 10 },
  { id: "perfect-reader", title: "Perfect Reader", description: "Complete a chapter with perfect scores", earned: (t) => t.perfectChapters >= 1 },
  { id: "knowledge-master", title: "Knowledge Master", description: "Complete an entire book", earned: (t) => t.booksCompleted >= 1 },
];
