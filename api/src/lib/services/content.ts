import { llm } from "../ai/llm";
import type { ChapterInput, RetryNotes } from "../ai/types";
import { ProcessingError } from "../errors";
import { buildGame } from "../games/build";
import { SourceText } from "../games/grounding";
import {
  checkedConnections, checkedRaps, checkedStories, checkQuestion, checkRiddle, checkSequence, checkTerm, conceptSchema, factSchema, groundedItems, knowledgeSchema, MINIMUMS,
  pairSchema, questionSchema, riddleSchema, sequenceSchema, termSchema, uniqueBy, type ChapterKnowledge,
} from "../games/knowledge";
import { GAME_TYPES, type GameType } from "../games/types";

const ATTEMPTS = 4;
export interface ChapterSource extends ChapterInput {
  pages: { number: number; start: number }[];
}

/** Roughly how much of the wait each step takes, out of 100. */
const STEPS = { concepts: 20, questions: 18, pairs: 12, connections: 10, check: 12, verses: 12, stories: 10 }; // The last 6 are for checking the audio material.

/** Audio material is a bonus on top of the chapter, so it gets fewer attempts. */
const AUDIO_ATTEMPTS = 2;

/** One unreadable reply costs an attempt, not the whole book. Anything else, such as a bad key, still stops the job. */
export function tolerate(e: unknown): string[] {
  if (e instanceof ProcessingError && e.code === "ai_invalid_output") return ["Your last reply was cut off or was not valid JSON. Keep it shorter."];
  throw e;
}

/**
 * Generates everything the games need, checking each item against the chapter.
 * Good items are kept between attempts, and each retry asks only for what is still missing.
 * Pass existing knowledge to top it up. `onProgress` hears how much is done, from 0 to 1.
 */
export async function generateKnowledge(chapter: ChapterSource, existing?: ChapterKnowledge, onProgress: (done: number) => void = () => {}): Promise<{ knowledge: ChapterKnowledge; title: string | null }> {
  const source = new SourceText(chapter.text, chapter.pages);
  const k: ChapterKnowledge = { summary: "", concepts: [], facts: [], terms: [], questions: [], pairs: [], sequences: [], connections: [], raps: [], riddles: [], stories: [], ...existing };
  let title: string | null = null;
  let done = 0;
  const finished = (step: keyof typeof STEPS) => onProgress((done += STEPS[step]) / 100);

  async function fill(missing: () => string[], have: () => string[], ask: (retry?: RetryNotes) => Promise<string[]>, attempts = ATTEMPTS) {
    let retry: RetryNotes | undefined = existing ? { problems: missing(), alreadyHave: have() } : undefined;
    for (let i = 0; i < attempts && missing().length; i++) {
      const problems = await ask(retry).catch(tolerate);
      retry = { problems: [...missing(), ...problems], alreadyHave: have() };
    }
  }
  const short = (have: number, need: number, what: string) => (have < need ? [`Need at least ${need - have} more ${what}.`] : []);

  await fill(
    () => [
      ...short(k.concepts.length, MINIMUMS.concepts, "concepts"),
      ...short(k.facts.length, MINIMUMS.facts, "facts"),
      ...short(k.terms.length, MINIMUMS.terms, "terms"),
      ...short(k.terms.filter((t) => t.word.length === 5).length, MINIMUMS.fiveLetterTerms, "terms with exactly 5 letters"),
    ],
    () => [...k.terms.map((t) => t.word), ...k.concepts.map((c) => c.name)],
    async (retry) => {
      const raw = await llm().extractConcepts(chapter, retry);
      if (typeof raw.title === "string") title ??= raw.title.trim().slice(0, 120) || null;
      if (!k.summary && typeof raw.summary === "string") k.summary = raw.summary.trim().slice(0, 2000);
      const concepts = groundedItems(raw.concepts, conceptSchema, "concept", source);
      const facts = groundedItems(raw.facts, factSchema, "fact", source);
      const terms = groundedItems(raw.terms, termSchema, "term", source, checkTerm(source, chapter.language));
      k.concepts = uniqueBy([...k.concepts, ...concepts.items], (c) => c.name).slice(0, 15);
      k.facts = uniqueBy([...k.facts, ...facts.items], (f) => f.text).slice(0, 20);
      k.terms = uniqueBy([...k.terms, ...terms.items], (t) => t.word).slice(0, 40);
      return [...concepts.problems, ...facts.problems, ...terms.problems];
    },
  );
  if (!k.summary) k.summary = (await llm().generateSummary(chapter)).trim().slice(0, 2000);
  finished("concepts");

  let unchecked = false;
  const addQuestions = async (retry?: RetryNotes) => {
    unchecked = true;
    const raw = await llm().generateGameContent(chapter, "questions", retry);
    const { items, problems } = groundedItems(raw.questions, questionSchema, "question", source, checkQuestion);
    k.questions = uniqueBy([...k.questions, ...items], (q) => q.question).slice(0, 40);
    return problems;
  };
  const addPairs = async (retry?: RetryNotes) => {
    const raw = await llm().generateGameContent(chapter, "pairs", retry);
    const pairs = groundedItems(raw.pairs, pairSchema, "pair", source);
    const sequences = groundedItems(raw.sequences, sequenceSchema, "sequence", source, checkSequence);
    k.pairs = uniqueBy(uniqueBy([...k.pairs, ...pairs.items], (p) => p.left), (p) => p.right).slice(0, 20);
    k.sequences = uniqueBy([...k.sequences, ...sequences.items], (s) => s.title).slice(0, 5);
    return [...pairs.problems, ...sequences.problems];
  };
  const addConnections = async (retry?: RetryNotes) => {
    unchecked = true;
    const raw = await llm().generateGameContent(chapter, "connections", retry);
    const boards = checkedConnections(raw.connections, source, chapter.language);
    k.connections = [...k.connections, ...boards.items].slice(0, 5);
    return boards.problems;
  };
  const missingQuestions = () => short(k.questions.length, MINIMUMS.questions, "questions");
  const missingPairs = () => short(k.pairs.length, MINIMUMS.pairs, "pairs");
  const missingConnections = () => short(k.connections.length, 1, "connections puzzles");

  async function addAudio() {
    const missingVerses = () => [...short(k.raps.length, MINIMUMS.raps, "raps"), ...short(k.riddles.length, MINIMUMS.riddles, "riddles")];
    const missingStories = () => short(k.stories.length, MINIMUMS.stories, "stories");
    const before = k.raps.length + k.riddles.length + k.stories.length;
    await Promise.all([
      fill(missingVerses, () => k.riddles.map((r) => r.word), async (retry) => {
        const raw = await llm().generateGameContent(chapter, "verses", retry);
        const raps = checkedRaps(raw.raps, source, chapter.language);
        const riddles = groundedItems(raw.riddles, riddleSchema, "riddle", source, checkRiddle(source, chapter.language));
        k.raps = uniqueBy([...k.raps, ...raps.items], (r) => r.title).slice(0, 4);
        k.riddles = uniqueBy([...k.riddles, ...riddles.items], (r) => r.word).slice(0, 24);
        return [...raps.problems, ...riddles.problems];
      }, AUDIO_ATTEMPTS).then(() => finished("verses")),
      fill(missingStories, () => k.stories.map((s) => s.title), async (retry) => {
        const raw = await llm().generateGameContent(chapter, "stories", retry);
        const stories = checkedStories(raw.stories, source);
        k.stories = uniqueBy([...k.stories, ...stories.items], (s) => s.title).slice(0, 4);
        return stories.problems;
      }, AUDIO_ATTEMPTS).then(() => finished("stories")),
    ]);
    if (k.raps.length + k.riddles.length + k.stories.length === before) return;
    const issues = await llm().validateAudioContent(chapter, k).catch((e) => (tolerate(e), []));
    const sound = (kind: string) => (_: unknown, i: number) => !issues.some((x) => x.kind === kind && x.index === i);
    k.raps = k.raps.filter(sound("rap"));
    k.riddles = k.riddles.filter(sound("riddle"));
    k.stories = k.stories.filter(sound("story"));
  }

  await Promise.all([
    fill(missingQuestions, () => k.questions.map((q) => q.question), addQuestions).then(() => finished("questions")),
    fill(missingPairs, () => k.pairs.map((p) => p.left), addPairs).then(() => finished("pairs")),
    fill(missingConnections, () => [], addConnections).then(() => finished("connections")),
  ]);

  // A second look catches what rules cannot, such as a question with two right answers.
  if (unchecked && (k.questions.length || k.connections.length)) {
    const issues = await llm().validateGameContent(chapter, k).catch((e) => (tolerate(e), []));
    const bad = (kind: string) => new Set(issues.filter((i) => i.kind === kind).map((i) => i.index));
    const [q, c] = [bad("question"), bad("connections")];
    k.questions = k.questions.filter((_, i) => !q.has(i));
    k.connections = k.connections.filter((_, i) => !c.has(i));
    const reasons = issues.map((i) => i.reason);
    if (k.questions.length < 10) await addQuestions({ problems: [...missingQuestions(), ...reasons], alreadyHave: k.questions.map((x) => x.question) }).catch(tolerate);
    if (!k.connections.length && c.size) await addConnections({ problems: [...missingConnections(), ...reasons], alreadyHave: [] }).catch(tolerate);
  }

  finished("check");

  // The book is still playable without its audio games, so a problem here never fails the chapter.
  await addAudio().catch((e) => console.error(`Audio games skipped: ${e instanceof ProcessingError ? e.code : e instanceof Error ? e.name : "unknown"}`));

  onProgress(1);

  const checked = knowledgeSchema.safeParse(k);
  if (!checked.success) throw new ProcessingError("content_unusable", `Not enough could be learned from "${chapter.title}" to build its games. Try again.`);
  return { knowledge: checked.data, title };
}

export function buildAll(knowledge: ChapterKnowledge, seed: string) {
  const games: Partial<Record<GameType, unknown>> = {};
  for (const type of GAME_TYPES) {
    const content = buildGame(type, knowledge, seed, 0);
    if (content) games[type] = content;
  }
  return games;
}
