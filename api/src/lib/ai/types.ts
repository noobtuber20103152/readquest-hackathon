import type { ChapterKnowledge } from "../games/knowledge";
import type { Kind } from "../games/localised";

export interface ChapterBoundary {
  title: string;
  startPage: number;
}
export interface ChapterInput {
  title: string;
  language: string;
  text: string;
}
export interface ContentIssue {
  kind: "question" | "connections" | "rap" | "riddle" | "story";
  index: number;
  reason: string;
}
/** Sent back to the model on a retry: what was wrong, and what it already produced correctly. */
export interface RetryNotes {
  problems: string[];
  alreadyHave: string[];
}

/**
 * Reasoning tasks. Swap the model with the LLM_* settings, or the provider by implementing this.
 * Generation methods return unvalidated JSON; services/content.ts checks and grounds every item.
 */
export interface PrimaryLLMProvider {
  detectChapters(pages: { number: number; opening: string }[]): Promise<ChapterBoundary[]>;
  generateSummary(chapter: ChapterInput): Promise<string>;
  extractConcepts(chapter: ChapterInput, retry?: RetryNotes): Promise<Record<string, unknown>>;
  generateGameContent(chapter: ChapterInput, kind: "questions" | "pairs" | "connections" | "verses" | "stories", retry?: RetryNotes): Promise<Record<string, unknown>>;
  validateGameContent(chapter: ChapterInput, knowledge: Pick<ChapterKnowledge, "questions" | "connections">): Promise<ContentIssue[]>;
  /** The same second look, for what the audio games say aloud. */
  validateAudioContent(chapter: ChapterInput, knowledge: Pick<ChapterKnowledge, "raps" | "riddles" | "stories">): Promise<ContentIssue[]>;
  /** Rewrites numbered game items in another language, keeping each one's number in `n`. */
  localise(kind: Kind, items: Record<string, unknown>[], language: { name: string; script: string | null }): Promise<Record<string, unknown>>;
  /** Explains the idea behind a quiz question without naming the answer. In the question's language unless another is given. */
  explain(input: { question: string; options: string[]; passages: string[]; language?: string }): Promise<string>;
}

export interface SpeechStyle {
  /** Which kind of performer to use. The provider picks a matching voice. */
  voice?: "rapper" | "host" | "narrator";
  pace?: number;
  /** 0 to 1. Higher is livelier. */
  expression?: number;
}
export interface ListeningProvider {
  /** Turns a short recording into text: in the given language's own script, or in Latin letters whatever mix of languages was spoken. */
  transcribe(audio: Buffer, format: "m4a" | "webm" | "wav" | "mp3", keyterms: string[], language?: string): Promise<string>;
}
export interface SpeechProvider {
  readonly name: string;
  readonly voice: string;
  readonly maxChars: number;
  supports(language: string): boolean;
  /** Returns MP3 bytes. */
  generateSpeech(text: string, language: string, style?: SpeechStyle): Promise<Buffer>;
}

export interface TranslationProvider {
  /** The most text one request may hold. */
  readonly maxChars: number;
  translate(text: string, from: string, to: string): Promise<string>;
}

export interface EmbeddingProvider {
  generateEmbeddings(texts: string[]): Promise<number[][]>;
}

export interface ReadPage {
  /** Starts at 1 within the file that was sent. */
  number: number;
  /** In reading order. `kind` is the provider's name for the part of the page, such as "section-title". */
  blocks: { kind: string; text: string }[];
}
export type ReadingStatus = { state: "working" | "done" } | { state: "failed"; message: string; retryable: boolean };
/** Turns pictures of pages into text. Reading takes a while, so it runs as a job on the provider's side. */
export interface ReadingProvider {
  readonly maxPages: number;
  /** Sending the same `key` again returns the first job, so an interrupted run never pays twice. */
  start(pdf: Buffer, key: string, language?: string): Promise<string>;
  status(jobId: string): Promise<ReadingStatus>;
  pages(jobId: string): Promise<ReadPage[]>;
}
