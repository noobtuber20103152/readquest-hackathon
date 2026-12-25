import { z } from "zod";
import { normalize, SourceText } from "./grounding";

/** What the AI extracts from a chapter. Every puzzle is built from this, so replays need no new AI calls. */
const text = (max: number) => z.string().trim().min(1).max(max);
const quote = text(500);

export const conceptSchema = z.object({ name: text(80), explanation: text(500), quote });
export const factSchema = z.object({ text: text(300), quote });
export const termSchema = z.object({
  word: z.string().trim().toUpperCase().regex(/^[A-Z]{3,12}$/, "must be a single word of 3 to 12 letters, A to Z"),
  definition: text(240),
  hint: text(240),
  quote,
});
export const questionSchema = z.object({
  question: text(400),
  correct: text(160),
  distractors: z.array(text(160)).length(3),
  explanation: text(500),
  hint: text(300),
  conceptNote: text(500),
  difficulty: z.enum(["easy", "medium", "hard", "expert"]),
  concept: text(80),
  quote,
});
export const pairSchema = z.object({ left: text(60), right: text(120), kind: text(40), quote });
export const sequenceSchema = z.object({ title: text(160), items: z.array(text(160)).min(4).max(7), explanation: text(500), quote });
export const groupSchema = z.object({ category: text(80), words: z.array(text(24)).length(4), explanation: text(300) });
export const connectionsSchema = z.object({ groups: z.array(groupSchema).length(4) });

const word = termSchema.shape.word;
/** Each bar is a rhyming couplet. `punch` stops just before `word`, which the player supplies. */
export const barSchema = z.object({ setup: text(110), punch: text(110), word, quote });
export const rapSchema = z.object({ title: text(80), bars: z.array(barSchema) });
export const riddleSchema = z.object({ word, clue: text(200), hinglish: text(200), aliases: z.array(text(40)).max(6), quote });
export const storyLineSchema = z.object({ text: text(160), lie: z.boolean(), truth: z.string().trim().max(240), quote });
export const storySchema = z.object({ title: text(80), lines: z.array(storyLineSchema) });
export const LIES = 3;

const located = { page: z.number().int() };
export const knowledgeSchema = z.object({
  summary: text(2000),
  concepts: z.array(conceptSchema.extend(located)).min(3),
  facts: z.array(factSchema.extend({ ...located, offset: z.number() })),
  terms: z.array(termSchema.extend(located)),
  questions: z.array(questionSchema.extend(located)),
  pairs: z.array(pairSchema.extend(located)),
  sequences: z.array(sequenceSchema.extend(located)),
  connections: z.array(connectionsSchema),
  // Chapters processed before the audio games existed don't have these.
  raps: z.array(rapSchema.extend({ bars: z.array(barSchema.extend(located)).min(3).max(4) })).default([]),
  riddles: z.array(riddleSchema.extend(located)).default([]),
  stories: z.array(storySchema.extend({ lines: z.array(storyLineSchema.extend(located)).min(7).max(12) })).default([]),
});
export type ChapterKnowledge = z.infer<typeof knowledgeSchema>;

export const MINIMUMS = { concepts: 4, facts: 5, terms: 12, fiveLetterTerms: 2, questions: 14, pairs: 6, raps: 1, riddles: 8, stories: 1 } as const;

export interface Kept<T> {
  items: T[];
  problems: string[];
}
/** Parses items one at a time so one bad entry does not discard a whole response. */
function keep<T>(raw: unknown, schema: z.ZodType<T>, label: string, check?: (item: T) => string | null): Kept<T> {
  const items: T[] = [];
  const problems: string[] = [];
  (Array.isArray(raw) ? raw : []).forEach((value, i) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      problems.push(`${label} ${i + 1}: ${parsed.error.issues.map((x) => `${x.path.join(".")} ${x.message}`).join("; ")}`);
      return;
    }
    const problem = check?.(parsed.data);
    if (problem) problems.push(`${label} ${i + 1}: ${problem}`);
    else items.push(parsed.data);
  });
  return { items, problems };
}

/** Keeps items whose quote really is in the chapter, and records where it was found. */
export function groundedItems<T extends { quote: string }>(
  raw: unknown,
  schema: z.ZodType<T>,
  label: string,
  source: SourceText,
  check?: (item: T) => string | null,
): Kept<T & { page: number; offset: number }> {
  const kept = keep(raw, schema, label, (item) => {
    const problem = check?.(item);
    if (problem) return problem;
    return source.locate(item.quote) < 0 ? "its quote does not appear in the chapter. Copy the quote word for word" : null;
  });
  return {
    ...kept,
    items: kept.items.map((item) => {
      const offset = source.locate(item.quote);
      return { ...item, offset, page: source.pageAt(offset) };
    }),
  };
}

export const checkTerm = (source: SourceText, language: string) => (t: z.infer<typeof termSchema>) => {
  if (language === "en" && !source.containsWord(t.word)) return `"${t.word}" does not appear in the chapter`;
  const w = t.word.toLowerCase();
  if (normalize(t.definition).split(" ").includes(w) || normalize(t.hint).split(" ").includes(w)) return `the clue gives away "${t.word}"`;
  return null;
};
export function checkQuestion(q: z.infer<typeof questionSchema>): string | null {
  const options = [q.correct, ...q.distractors].map(normalize);
  if (new Set(options).size !== 4) return "its four options are not all different";
  if (q.distractors.some((d) => /^(all|none|both) (of|a)\b/i.test(d)) || /^(all|none|both) (of|a)\b/i.test(q.correct)) return 'avoid "all of the above" style options';
  if (normalize(q.correct).length > 3) {
    if (normalize(q.hint).includes(normalize(q.correct))) return "the hint gives away the answer";
  }
  return null;
}
export function checkSequence(s: z.infer<typeof sequenceSchema>): string | null {
  return new Set(s.items.map(normalize)).size === s.items.length ? null : "it repeats a step";
}
export function checkConnections(c: z.infer<typeof connectionsSchema>): string | null {
  const words = c.groups.flatMap((g) => g.words.map(normalize));
  if (new Set(words).size !== 16) return "it needs 16 different words, each in exactly one group";
  if (new Set(c.groups.map((g) => normalize(g.category))).size !== 4) return "its four categories must be different";
  const leak = c.groups.find((g) => g.words.some((w) => normalize(g.category) === normalize(w)));
  return leak ? `the category "${leak.category}" is also one of its words` : null;
}
export function checkedConnections(raw: unknown, source: SourceText, language: string): Kept<z.infer<typeof connectionsSchema>> {
  return keep(raw, connectionsSchema, "connections puzzle", (c) => {
    const problem = checkConnections(c);
    if (problem || language !== "en") return problem;
    const missing = c.groups.flatMap((g) => g.words).filter((w) => !source.containsWord(w));
    // A few connecting words may be paraphrased, but the puzzle has to come from the chapter.
    return missing.length > 4 ? `these words are not in the chapter: ${missing.join(", ")}` : null;
  });
}
const says = (line: string, w: string) => ` ${normalize(line)} `.includes(` ${w.toLowerCase()} `);
export const checkRiddle = (source: SourceText, language: string) => (r: z.infer<typeof riddleSchema>) => {
  if (language === "en" && !source.containsWord(r.word)) return `"${r.word}" does not appear in the chapter`;
  return says(r.clue, r.word) || says(r.hinglish, r.word) ? `the clue gives away "${r.word}"` : null;
};
/** Drops bars that aren't supported or that give an answer away, and keeps a rap with at least three left. */
export function checkedRaps(raw: unknown, source: SourceText, language: string): Kept<ChapterKnowledge["raps"][number]> {
  const problems: string[] = [];
  const items = (Array.isArray(raw) ? raw : []).flatMap((value, i) => {
    const label = `rap ${i + 1}`;
    const title = text(80).safeParse(value?.title);
    const bars = groundedItems(value?.bars, barSchema, `${label} bar`, source, (b) =>
      language === "en" && !source.containsWord(b.word) ? `"${b.word}" does not appear in the chapter` : null);
    problems.push(...bars.problems);
    const kept = uniqueBy(bars.items, (b) => b.word)
      .filter((b, _, all) => {
        const leaked = all.some((o) => says(o.setup, b.word) || says(o.punch, b.word));
        if (leaked) problems.push(`${label}: "${b.word}" is an answer, so no line may contain it`);
        return !leaked;
      })
      .slice(0, 4).map(({ setup, punch, word, quote, page }) => ({ setup, punch, word, quote, page }));
    if (title.success && kept.length >= 3) return [{ title: title.data, bars: kept }];
    problems.push(`${label}: it needs a title and four sound bars`);
    return [];
  });
  return { items, problems };
}
/** Drops unsupported lines, then requires exactly three lies, none of them in the opening line. */
export function checkedStories(raw: unknown, source: SourceText): Kept<ChapterKnowledge["stories"][number]> {
  const problems: string[] = [];
  const items = (Array.isArray(raw) ? raw : []).flatMap((value, i) => {
    const label = `story ${i + 1}`;
    const title = text(80).safeParse(value?.title);
    const found = groundedItems(value?.lines, storyLineSchema, `${label} line`, source, (l) =>
      l.lie && (!l.truth || normalize(l.truth) === normalize(l.text)) ? "a lie needs its correction in truth" : l.lie && source.locate(l.text) >= 0 ? "it is marked as a lie but the chapter says it" : null);
    problems.push(...found.problems);
    const lines = found.items.slice(0, 12).map(({ text, lie, truth, quote, page }) => ({ text, lie, truth: lie ? truth : "", quote, page }));
    const lies = lines.filter((l) => l.lie).length;
    if (title.success && lines.length >= 7 && lies === LIES && !lines[0].lie) return [{ title: title.data, lines }];
    problems.push(`${label}: it needs a title, 7 to 12 sound lines, a true first line and exactly ${LIES} lies. ${lines.length} lines and ${lies} lies were usable`);
    return [];
  });
  return { items, problems };
}
export function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = normalize(key(i));
    return seen.has(k) ? false : (seen.add(k), true);
  });
}
