import { shuffle, type Rng } from "./random";
import { GAME_TYPES, type GameType } from "./types";

export interface GameQueue {
  gameOrder: GameType[];
  /** Games finished in the current cycle. */
  done: GameType[];
  cycleNumber: number;
  lastGameType: GameType | null;
}
export function newCycle(previous: GameQueue | null, rng: Rng = Math.random): GameQueue {
  const last = previous?.lastGameType ?? null;
  const gameOrder = shuffle(GAME_TYPES, rng);
  if (gameOrder[0] === last) {
    const swap = 1 + Math.floor(rng() * (gameOrder.length - 1));
    [gameOrder[0], gameOrder[swap]] = [gameOrder[swap], gameOrder[0]];
  }
  return { gameOrder, done: [], cycleNumber: (previous?.cycleNumber ?? 0) + 1, lastGameType: last };
}
export const nextGame = (q: GameQueue, available: GameType[]) => q.gameOrder.find((g) => !q.done.includes(g) && available.includes(g)) ?? null;

/** Records a finished game. A replay of one already done this cycle changes nothing. */
export function advance(q: GameQueue, played: GameType, available: GameType[], rng: Rng = Math.random): GameQueue {
  if (q.done.includes(played)) return q;
  const updated = { ...q, done: [...q.done, played], lastGameType: played };
  return nextGame(updated, available) ? updated : newCycle(updated, rng);
}
