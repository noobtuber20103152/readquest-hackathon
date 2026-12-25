import type { z } from "zod";

export const GAME_TYPES = ["millionaire", "wordle", "crossword", "memory", "order", "connections", "hangman", "wordsearch", "rap", "antakshari", "spotlie"] as const;
export type GameType = (typeof GAME_TYPES)[number];

export interface SourceReference {
  page: number;
  quote: string;
}
export interface Review {
  prompt: string;
  answer: string;
  explanation: string;
  correct: boolean;
  page?: number;
}
export interface GameResult {
  won: boolean;
  /** 0 to 1. */
  score: number;
  correct: number;
  incorrect: number;
  hintsUsed: number;
  perfect: boolean;
  /** XP earned inside the game, on top of the completion award. */
  bonusXP: number;
  reviews: Review[];
}
export interface Applied<S> {
  state: S;
  feedback: Record<string, unknown>;
}

/** One line for the voice to say. `hinglish` lines are read by the Hindi voice whatever the chapter's language. */
export interface Clip {
  text: string;
  voice: "rapper" | "host" | "narrator";
  hinglish?: boolean;
}

/**
 * Rules for one game. Engines are pure: no database, network or clock.
 * `view` is everything the app may see. Answers stay out of it until they are revealed.
 */
export interface GameEngine<C, S, M> {
  content: z.ZodType<C>;
  move: z.ZodType<M>;
  init(content: C): S;
  apply(content: C, state: S, move: M): Applied<S>;
  view(content: C, state: S): Record<string, unknown>;
  /** Null while the game is still being played. */
  result(content: C, state: S): GameResult | null;
  /** Audio games only: what the voice says for a key, or null when the player may not hear it yet. */
  clip?(content: C, state: S, key: string): Clip | null;
  /** Games answered by voice: words the speech model should listen for. Never only the answer, which would bias it. */
  keyterms?(content: C): string[];
}
export class InvalidMove extends Error {}
