import { z } from "zod";
import { normalize } from "./grounding";
import { checkConnections, checkQuestion, checkSequence, LIES, termSchema, type ChapterKnowledge } from "./knowledge";
import { lettersOf, scriptOf, tidyWord, writtenIn } from "./letters";

/** What the AI rewrites for a reader of another language. Everything else about an item, such as its page and quote, stays. */
const text = z.string().trim().min(1).max(1200);
export const localisedShapes = {
  overview: z.object({ title: text, summary: text.max(4000) }),
  concepts: z.object({ name: text, explanation: text }),
  facts: z.object({ text }),
  terms: z.object({ word: text, definition: text, hint: text }),
  questions: z.object({ question: text, correct: text, distractors: z.array(text).length(3), explanation: text, hint: text, conceptNote: text }),
  pairs: z.object({ left: text, right: text, kind: text }),
  sequences: z.object({ title: text, items: z.array(text), explanation: text }),
  connections: z.object({ groups: z.array(z.object({ category: text, words: z.array(text).length(4), explanation: text })).length(4) }),
  raps: z.object({ title: text, bars: z.array(z.object({ setup: text, punch: text, word: text })) }),
  riddles: z.object({ word: text, clue: text, aliases: z.array(text) }),
  stories: z.object({ title: text, lines: z.array(z.object({ text, truth: z.string().trim() })) }),
};
export type Kind = keyof typeof localisedShapes;
type Item<K extends Kind> = K extends "overview" ? { title: string; summary: string } : ChapterKnowledge[Exclude<K, "overview">][number];
export interface Batch<K extends Kind = Kind> {
  id: string;
  kind: K;
  items: Item<K>[];
}

/** How many of each kind are worth rewriting, and how many fit in one short reply. Short replies fail less and cost little to repeat. */
const PLAN: [Exclude<Kind, "overview">, most: number, each: number][] = [
  ["concepts", 8, 8], ["terms", 30, 10], ["questions", 16, 4], ["pairs", 12, 12], ["facts", 10, 10], ["sequences", 3, 3], ["connections", 2, 1], ["raps", 2, 1], ["riddles", 12, 6], ["stories", 2, 1],
];
export function batchesOf(title: string, k: ChapterKnowledge): Batch[] {
  const batches: Batch[] = [{ id: "overview", kind: "overview", items: [{ title, summary: k.summary }] }];
  for (const [kind, most, each] of PLAN) {
    const items = k[kind].slice(0, most);
    for (let i = 0; i < items.length; i += each) batches.push({ id: `${kind}-${i / each + 1}`, kind, items: items.slice(i, i + each) as Batch["items"] });
  }
  return batches;
}
/** Only the fields to rewrite, with the lies marked in a story so they can be kept. */
export function forTranslation(kind: Kind, item: Batch["items"][number]): Record<string, unknown> {
  const pick = (shape: z.ZodType, value: unknown): unknown => {
    if (shape instanceof z.ZodArray) return (value as unknown[]).map((v) => pick(shape.element as z.ZodType, v));
    if (shape instanceof z.ZodObject) return Object.fromEntries(Object.entries(shape.shape).map(([k, s]) => [k, pick(s as z.ZodType, (value as Record<string, unknown>)[k])]));
    return value;
  };
  const picked = pick(localisedShapes[kind], item) as Record<string, unknown>;
  return kind === "stories" ? { ...picked, lines: (item as Item<"stories">).lines.map(({ text, lie, truth }) => ({ text, lie, truth })) } : picked;
}

const says = (line: string, word: string) => ` ${normalize(line)} `.includes(` ${normalize(word)} `);
const bare = (s: string) => s.replace(/[.।\s]+$/, "");
/** A single word for the word games, or null when it can't be one. */
function gameWord(raw: string, language: string): string | null {
  const script = scriptOf(language);
  if (!script) return termSchema.shape.word.safeParse(raw).data ?? null;
  const word = tidyWord(raw);
  const letters = lettersOf(word);
  return letters.join("") === word && letters.length >= 2 && letters.length <= 10 && new RegExp(`^[\\p{Script=${script}}\\p{M}]+$`, "u").test(word) ? word : null;
}

type Fix<K extends Kind> = (source: Item<K>, t: z.infer<(typeof localisedShapes)[K]>, language: string) => Item<K> | null;
const fixes: { [K in Kind]: Fix<K> } = {
  overview: (_, t) => t,
  concepts: (s, t) => ({ ...s, ...t }),
  facts: (s, t) => ({ ...s, ...t }),
  terms(s, t, language) {
    const word = gameWord(t.word, language);
    return word && !says(t.definition, word) && !says(t.hint, word) ? { ...s, word, definition: bare(t.definition), hint: bare(t.hint) } : null;
  },
  // The concept keeps its name, so a reader's strong and weak ideas add up across languages.
  questions(s, t) {
    const q = { ...s, ...t };
    return checkQuestion(q) ? null : q;
  },
  pairs: (s, t) => ({ ...s, ...t }),
  sequences(s, t) {
    const q = { ...s, ...t };
    return t.items.length !== s.items.length || checkSequence(q) ? null : q;
  },
  connections: (_, t) => (checkConnections(t) ? null : t),
  raps(s, t, language) {
    if (t.bars.length !== s.bars.length) return null;
    const bars = t.bars.flatMap((b, i) => {
      const word = gameWord(b.word, language);
      return word ? [{ ...s.bars[i], ...b, word }] : [];
    });
    const sound = bars.filter((b, i) => !bars.some((o, n) => says(o.setup, b.word) || says(o.punch, b.word) || (n < i && o.word === b.word)));
    return sound.length >= 3 ? { title: t.title, bars: sound } : null;
  },
  riddles(s, t, language) {
    const word = gameWord(t.word, language);
    return word && !says(t.clue, word) ? { ...s, word, clue: t.clue, hinglish: "", aliases: t.aliases.slice(0, 6) } : null;
  },
  stories(s, t) {
    if (t.lines.length !== s.lines.length) return null;
    const lines = s.lines.map((l, i) => ({ ...l, text: t.lines[i].text, truth: l.lie ? t.lines[i].truth : "" }));
    const sound = lines.filter((l) => l.lie).every((l) => l.truth && normalize(l.truth) !== normalize(l.text));
    return sound && lines.filter((l) => l.lie).length === LIES ? { title: t.title, lines } : null;
  },
};
const wordsIn = (value: unknown): string => (typeof value === "string" ? value : value && typeof value === "object" ? Object.values(value).map(wordsIn).join(" ") : "");
/** Puts a rewritten item back together, or returns null when it breaks a rule of its game. */
export function localisedItem(kind: Kind, source: Batch["items"][number], raw: unknown, language: string): Batch["items"][number] | null {
  const parsed = localisedShapes[kind].safeParse(raw);
  if (!parsed.success || !writtenIn(wordsIn(parsed.data), language)) return null;
  return (fixes[kind] as Fix<Kind>)(source as never, parsed.data as never, language);
}

/** Joins finished batches into the same shape a chapter's own material has, so every puzzle builder works on it. */
export function assemble(batches: { kind: Kind; items: unknown[] }[]): { title: string | null; knowledge: ChapterKnowledge } {
  const all = <K extends Kind>(kind: K) => batches.filter((b) => b.kind === kind).flatMap((b) => b.items) as Item<K>[];
  const unique = <T>(items: T[], key: (item: T) => string) => [...new Map(items.map((i) => [normalize(key(i)), i])).values()];
  const [overview] = all("overview");
  return {
    title: overview?.title ?? null,
    knowledge: {
      summary: overview?.summary ?? "", concepts: all("concepts"), facts: all("facts"), terms: unique(all("terms"), (t) => t.word), questions: all("questions"),
      pairs: unique(unique(all("pairs"), (p) => p.left), (p) => p.right), sequences: all("sequences"), connections: all("connections"),
      raps: all("raps"), riddles: unique(all("riddles"), (r) => r.word), stories: all("stories"),
    },
  };
}
