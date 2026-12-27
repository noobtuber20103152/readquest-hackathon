import { z } from "zod";
import { antakshari, rap, spotlie } from "./audio-engines";
import { verifyCrossword } from "./crossword";
import { normalize } from "./grounding";
import { LETTERS, readWord } from "./letters";
import { InvalidMove, type GameEngine, type GameResult, type GameType, type Review } from "./types";
import { readLine } from "./wordsearch";

const page = z.number().int();
const giveUp = z.object({ type: z.literal("giveUp") });
const letters = z.string().regex(new RegExp(`^[${LETTERS}]+$`));
/** Only in puzzles with Indian letters. The app shows each stand-in character as the letter it stands for. */
const alphabet = z.record(z.string(), z.string()).optional();
const clued = z.object({ word: letters, definition: z.string(), hint: z.string(), page, alphabet });
const engine = <C, S, M>(e: GameEngine<C, S, M>) => e;

/* 1. Millionaire ------------------------------------------------------------------------------- */
const LADDER = [10, 10, 10, 20, 20, 20, 30, 30, 30, 50];
/** The run ends on the third wrong answer. Set to 1 for sudden death. */
const MAX_WRONG = 3;
const millionaireContent = z.object({
  questions: z.array(z.object({
    id: z.string(), question: z.string(), options: z.array(z.string()).length(4), answer: z.number().int().min(0).max(3),
    explanation: z.string(), hint: z.string(), conceptNote: z.string(), difficulty: z.string(), concept: z.string(), page,
  })).length(10),
});
interface MillionaireState { answers: number[]; used: string[]; removed: number[]; note: string | null; over: boolean }
export const millionaire = engine({
  content: millionaireContent,
  move: z.union([
    z.object({ type: z.literal("answer"), option: z.number().int().min(0).max(3) }),
    z.object({ type: z.literal("lifeline"), name: z.enum(["fifty", "hint", "askAi"]) }),
    giveUp,
  ]),
  init: (): MillionaireState => ({ answers: [], used: [], removed: [], note: null, over: false }),
  apply(c, s, m) {
    if (m.type === "giveUp") return { state: { ...s, over: true }, feedback: {} };
    const q = c.questions[s.answers.length];
    if (m.type === "lifeline") {
      if (s.used.includes(m.name)) throw new InvalidMove("That lifeline has already been used.");
      const used = [...s.used, m.name];
      if (m.name === "fifty") {
        const wrong = [0, 1, 2, 3].filter((i) => i !== q.answer);
        const removed = wrong.filter((_, i) => i !== q.question.length % 3);
        return { state: { ...s, used, removed }, feedback: { removed } };
      }
      const note = m.name === "hint" ? q.hint : q.conceptNote;
      return { state: { ...s, used, note }, feedback: { note } };
    }
    if (s.removed.includes(m.option)) throw new InvalidMove("That option has been removed.");
    const answers = [...s.answers, m.option];
    const wrong = answers.filter((a, i) => a !== c.questions[i].answer).length;
    return {
      state: { ...s, answers, removed: [], note: null, over: answers.length === 10 || wrong >= MAX_WRONG },
      feedback: { correct: m.option === q.answer, answer: q.answer, explanation: q.explanation, page: q.page },
    };
  },
  view(c, s) {
    const i = s.answers.length;
    const q = s.over ? undefined : c.questions[i];
    return {
      number: i + 1, total: 10, ladder: LADDER, used: s.used, removed: s.removed, note: s.note, maxWrong: MAX_WRONG,
      results: s.answers.map((a, k) => a === c.questions[k].answer),
      question: q ? { id: q.id, text: q.question, options: q.options, difficulty: q.difficulty } : null,
    };
  },
  result(c, s) {
    if (!s.over) return null;
    const right = s.answers.map((a, i) => a === c.questions[i].answer);
    const correct = right.filter(Boolean).length;
    return {
      won: s.answers.length === 10 && s.answers.length - correct < MAX_WRONG,
      score: correct / 10, correct, incorrect: right.length - correct, hintsUsed: s.used.length, perfect: correct === 10,
      bonusXP: right.reduce((sum, ok, i) => sum + (ok ? LADDER[i] : 0), 0),
      reviews: right.map((ok, i): Review => {
        const q = c.questions[i];
        return { prompt: q.question, answer: q.options[q.answer], explanation: q.explanation, correct: ok, page: q.page };
      }),
    };
  },
});

/* 2. Wordle ------------------------------------------------------------------------------------ */
export type Mark = "correct" | "present" | "absent";
export function markGuess(answer: string, guess: string): Mark[] {
  const marks: Mark[] = [...guess].map((ch, i) => (ch === answer[i] ? "correct" : "absent"));
  const spare = [...answer].filter((ch, i) => guess[i] !== ch);
  [...guess].forEach((ch, i) => {
    const at = spare.indexOf(ch);
    if (marks[i] !== "correct" && at >= 0) {
      marks[i] = "present";
      spare.splice(at, 1); // Each letter in the answer can only be matched once.
    }
  });
  return marks;
}
const WORDLE_TRIES = 6;
interface WordleState { guesses: string[]; hint: boolean; over: boolean }
export const wordle = engine({
  content: clued.extend({ word: letters.min(3).max(5) }),
  move: z.union([
    z.object({ type: z.literal("guess"), word: z.string().trim().toUpperCase().regex(new RegExp(`^[${LETTERS}]{3,5}$`)) }),
    z.object({ type: z.literal("hint") }),
    giveUp,
  ]),
  init: (): WordleState => ({ guesses: [], hint: false, over: false }),
  apply(c, s, m) {
    if (m.type === "giveUp") return { state: { ...s, over: true }, feedback: {} };
    if (m.type === "hint") return { state: { ...s, hint: true }, feedback: { hint: c.hint } };
    if (m.word.length !== c.word.length) throw new InvalidMove(`Enter ${c.word.length} letters.`);
    if (s.guesses.includes(m.word)) throw new InvalidMove("You've already tried that word.");
    const guesses = [...s.guesses, m.word];
    return {
      state: { ...s, guesses, over: m.word === c.word || guesses.length >= WORDLE_TRIES },
      feedback: { marks: markGuess(c.word, m.word), correct: m.word === c.word },
    };
  },
  view: (c, s) => ({
    alphabet: c.alphabet, length: c.word.length, tries: WORDLE_TRIES, definition: c.definition, hint: s.hint ? c.hint : null,
    guesses: s.guesses.map((word) => ({ word, marks: markGuess(c.word, word) })), answer: s.over ? c.word : null,
  }),
  result(c, s) {
    if (!s.over) return null;
    const won = s.guesses.at(-1) === c.word;
    return single(won, won ? 1 - Math.max(0, s.guesses.length - 3) * 0.15 : 0, won && s.guesses.length <= 3, s.hint ? 1 : 0, c);
  },
});
function single(won: boolean, score: number, perfect: boolean, hintsUsed: number, c: z.infer<typeof clued>): GameResult {
  return {
    won, score, perfect: perfect && !hintsUsed, hintsUsed, correct: won ? 1 : 0, incorrect: won ? 0 : 1, bonusXP: 0,
    reviews: [{ prompt: c.definition, answer: readWord(c.word, c.alphabet), explanation: c.definition, correct: won, page: c.page }],
  };
}

/* 3. Crossword --------------------------------------------------------------------------------- */
const crosswordContent = z.object({
  rows: z.number().int().min(3).max(15),
  cols: z.number().int().min(3).max(15),
  alphabet,
  entries: z.array(clued.extend({
    id: z.string(), number: z.number().int(), row: z.number().int(), col: z.number().int(), dir: z.enum(["across", "down"]),
  })).min(4),
}).refine((c) => verifyCrossword(c.rows, c.cols, c.entries), "The crossword grid is not valid.");
type CrosswordContent = z.infer<typeof crosswordContent>;
type Entry = CrosswordContent["entries"][number];
interface CrosswordState { cells: Record<string, string>; revealed: string[]; checks: number; over: boolean; gaveUp: boolean }
const entryCells = (e: Entry) =>
  [...e.word].map((letter, i) => [`${e.row + (e.dir === "down" ? i : 0)},${e.col + (e.dir === "across" ? i : 0)}`, letter] as const);
const solution = (c: CrosswordContent) => new Map<string, string>(c.entries.flatMap(entryCells));
const solved = (e: Entry, cells: Record<string, string>) => entryCells(e).every(([k, l]) => cells[k] === l);
const cellMap = z.record(z.string().regex(/^\d{1,2},\d{1,2}$/), z.string().regex(new RegExp(`^[${LETTERS}]?$`)));
export const crossword = engine({
  content: crosswordContent,
  move: z.union([
    z.object({ type: z.literal("fill"), cells: cellMap }),
    z.object({ type: z.literal("check"), cells: cellMap }),
    z.object({ type: z.literal("revealLetter"), cell: z.string(), cells: cellMap }),
    z.object({ type: z.literal("revealWord"), entry: z.string(), cells: cellMap }),
    giveUp,
  ]),
  init: (): CrosswordState => ({ cells: {}, revealed: [], checks: 0, over: false, gaveUp: false }),
  apply(c, s, m) {
    if (m.type === "giveUp") return { state: { ...s, over: true, gaveUp: true }, feedback: {} };
    const answer = solution(c);
    const cells: Record<string, string> = {};
    for (const [k, v] of Object.entries(m.cells)) if (v && answer.has(k)) cells[k] = v;
    for (const k of s.revealed) cells[k] = answer.get(k)!;
    const revealed = new Set(s.revealed);
    const reveal = (k: string) => {
      if (cells[k] !== answer.get(k)) revealed.add(k);
      cells[k] = answer.get(k)!;
    };
    let wrong: string[] | undefined;
    if (m.type === "revealLetter") {
      if (!answer.has(m.cell)) throw new InvalidMove("Choose a square first.");
      reveal(m.cell);
    } else if (m.type === "revealWord") {
      const e = c.entries.find((x) => x.id === m.entry);
      if (!e) throw new InvalidMove("Choose a word first.");
      entryCells(e).forEach(([k]) => reveal(k));
    } else if (m.type === "check") wrong = Object.keys(cells).filter((k) => cells[k] !== answer.get(k));
    const over = [...answer].every(([k, l]) => cells[k] === l);
    return {
      state: { cells, revealed: [...revealed], checks: s.checks + (m.type === "check" ? 1 : 0), over, gaveUp: false },
      feedback: { ...(wrong && { wrong }) },
    };
  },
  view: (c, s) => ({
    alphabet: c.alphabet, rows: c.rows, cols: c.cols, active: [...solution(c).keys()], cells: s.gaveUp ? Object.fromEntries(solution(c)) : s.cells, revealed: s.revealed,
    entries: c.entries.map((e) => ({
      id: e.id, number: e.number, row: e.row, col: e.col, dir: e.dir, length: e.word.length, clue: e.definition, solved: solved(e, s.cells),
    })),
  }),
  result(c, s) {
    if (!s.over) return null;
    const own = c.entries.map((e) => solved(e, s.cells) && !entryCells(e).some(([k]) => s.revealed.includes(k)));
    const correct = own.filter(Boolean).length;
    return {
      won: !s.gaveUp, score: s.gaveUp ? 0 : 1 - s.revealed.length / solution(c).size, correct, incorrect: c.entries.length - correct,
      hintsUsed: s.revealed.length, perfect: !s.gaveUp && !s.revealed.length, bonusXP: 0,
      reviews: c.entries.map((e, i) => ({ prompt: e.definition, answer: readWord(e.word, c.alphabet), explanation: e.hint, correct: own[i], page: e.page })),
    };
  },
});

/* 4. Memory Match ------------------------------------------------------------------------------ */
const memoryContent = z.object({
  pairs: z.array(z.object({ left: z.string(), right: z.string(), kind: z.string(), page })).min(6).max(10),
  /** cards[i] is the pair index and side shown at position i. */
  cards: z.array(z.object({ pair: z.number().int(), side: z.enum(["left", "right"]) })),
}).refine((c) => c.cards.length === c.pairs.length * 2 && new Set(c.cards.map((x) => x.pair + x.side)).size === c.cards.length, "Cards do not match pairs.");
interface MemoryState { matched: number[]; moves: number; missed: number[]; over: boolean }
export const memory = engine({
  content: memoryContent,
  move: z.union([z.object({ type: z.literal("flip"), a: z.number().int().min(0), b: z.number().int().min(0) }), giveUp]),
  init: (): MemoryState => ({ matched: [], moves: 0, missed: [], over: false }),
  apply(c, s, m) {
    if (m.type === "giveUp") return { state: { ...s, over: true }, feedback: {} };
    const [a, b] = [c.cards[m.a], c.cards[m.b]];
    if (!a || !b || m.a === m.b || s.matched.includes(a.pair) || s.matched.includes(b.pair)) throw new InvalidMove("Choose two face-down cards.");
    const match = a.pair === b.pair;
    const matched = match ? [...s.matched, a.pair] : s.matched;
    return {
      state: { matched, moves: s.moves + 1, missed: match ? s.missed : [...new Set([...s.missed, a.pair])], over: matched.length === c.pairs.length },
      feedback: { match },
    };
  },
  view: (c, s) => ({
    moves: s.moves, pairs: c.pairs.length,
    cards: c.cards.map((x, id) => ({ id, side: x.side, text: c.pairs[x.pair][x.side], matched: s.matched.includes(x.pair) })),
  }),
  result(c, s) {
    if (!s.over) return null;
    const n = c.pairs.length;
    const won = s.matched.length === n;
    const extra = Math.max(0, s.moves - Math.ceil(n * 1.75));
    return {
      won, score: won ? Math.max(0.2, 1 - extra / (n * 2.5)) : 0, correct: s.matched.length, incorrect: n - s.matched.length, hintsUsed: 0,
      perfect: won && extra === 0, bonusXP: 0,
      reviews: c.pairs.map((p, i) => ({ prompt: p.left, answer: p.right, explanation: p.kind, correct: s.matched.includes(i), page: p.page })),
    };
  },
});

/* 5. Order It ---------------------------------------------------------------------------------- */
const ORDER_TRIES = 3;
const orderContent = z.object({
  title: z.string(), explanation: z.string(), page,
  /** "chapter-order" is used when the chapter has no real sequence: put ideas in the order it presents them. */
  basis: z.enum(["sequence", "chapter-order"]),
  items: z.array(z.string()).min(4).max(7),
  shown: z.array(z.number().int()),
}).refine((c) => [...c.shown].sort((a, b) => a - b).every((v, i) => v === i) && c.shown.length === c.items.length, "Shown order is invalid.");
interface OrderState { order: number[]; tries: number; best: number; right: boolean[] | null; over: boolean }
export const order = engine({
  content: orderContent,
  move: z.union([z.object({ type: z.literal("submit"), order: z.array(z.number().int()) }), giveUp]),
  init: (c): OrderState => ({ order: c.items.map((_, i) => i), tries: 0, best: 0, right: null, over: false }),
  // Card ids are positions in `shown`, so they say nothing about the answer.
  apply(c, s, m) {
    if (m.type === "giveUp") return { state: { ...s, over: true }, feedback: {} };
    if (m.order.length !== c.items.length || new Set(m.order).size !== c.items.length || m.order.some((i) => c.shown[i] === undefined)) {
      throw new InvalidMove("Place every card once.");
    }
    const right = m.order.map((id, i) => c.shown[id] === i);
    const count = right.filter(Boolean).length;
    const tries = s.tries + 1;
    return {
      state: { order: m.order, tries, best: Math.max(s.best, count), right, over: count === c.items.length || tries >= ORDER_TRIES },
      feedback: { right, correct: count === c.items.length },
    };
  },
  view: (c, s) => ({
    title: c.title, basis: c.basis, tries: s.tries, maxTries: ORDER_TRIES, order: s.order, right: s.right,
    cards: c.shown.map((item, id) => ({ id, text: c.items[item] })),
    solution: s.over ? c.items : null, explanation: s.over ? c.explanation : null,
  }),
  result(c, s) {
    if (!s.over) return null;
    const n = c.items.length;
    const won = !!s.right && s.right.every(Boolean);
    return {
      won, score: won ? 1 - (s.tries - 1) * 0.25 : (s.best / n) * 0.5, correct: won ? n : s.best, incorrect: won ? 0 : n - s.best, hintsUsed: 0,
      perfect: won && s.tries === 1, bonusXP: 0,
      reviews: [{ prompt: c.title, answer: c.items.map((t, i) => `${i + 1}. ${t}`).join("\n"), explanation: c.explanation, correct: won, page: c.page }],
    };
  },
});

/* 6. Connections ------------------------------------------------------------------------------- */
const MISTAKES = 4;
const connectionsContent = z.object({
  groups: z.array(z.object({ category: z.string(), words: z.array(z.string()).length(4), explanation: z.string(), level: z.number().int().min(1).max(4) })).length(4),
  shown: z.array(z.string()).length(16),
}).refine((c) => {
  const words = c.groups.flatMap((g) => g.words);
  return new Set(words.map(normalize)).size === 16 && new Set(c.groups.map((g) => normalize(g.category))).size === 4 && words.every((w) => c.shown.includes(w));
}, "The puzzle needs 16 different words in four different categories.");
interface ConnectionsState { found: number[]; mistakes: number; tried: string[]; over: boolean }
export const connections = engine({
  content: connectionsContent,
  move: z.union([z.object({ type: z.literal("group"), words: z.array(z.string()).length(4) }), giveUp]),
  init: (): ConnectionsState => ({ found: [], mistakes: 0, tried: [], over: false }),
  apply(c, s, m) {
    if (m.type === "giveUp") return { state: { ...s, over: true }, feedback: {} };
    const open = c.groups.filter((_, i) => !s.found.includes(i)).flatMap((g) => g.words);
    if (new Set(m.words).size !== 4 || m.words.some((w) => !open.includes(w))) throw new InvalidMove("Choose four different words.");
    const key = [...m.words].sort().join("|");
    if (s.tried.includes(key)) throw new InvalidMove("You've already tried that group.");
    const overlap = c.groups.map((g) => g.words.filter((w) => m.words.includes(w)).length);
    const at = overlap.indexOf(4);
    if (at >= 0) {
      const found = [...s.found, at];
      return { state: { ...s, found, over: found.length === 4 }, feedback: { correct: true, group: c.groups[at] } };
    }
    const mistakes = s.mistakes + 1;
    return { state: { ...s, mistakes, tried: [...s.tried, key], over: mistakes >= MISTAKES }, feedback: { correct: false, oneAway: overlap.includes(3) } };
  },
  view: (c, s) => ({
    mistakesLeft: MISTAKES - s.mistakes, found: s.found.map((i) => c.groups[i]),
    words: s.over ? [] : c.shown.filter((w) => !s.found.some((i) => c.groups[i].words.includes(w))),
    missed: s.over ? c.groups.filter((_, i) => !s.found.includes(i)) : [],
  }),
  result(c, s) {
    if (!s.over) return null;
    const won = s.found.length === 4;
    return {
      won, score: won ? 1 - s.mistakes * 0.15 : s.found.length * 0.125, correct: s.found.length, incorrect: 4 - s.found.length, hintsUsed: 0,
      perfect: won && !s.mistakes, bonusXP: 0,
      reviews: c.groups.map((g, i) => ({ prompt: g.category, answer: g.words.join(", "), explanation: g.explanation, correct: s.found.includes(i) })),
    };
  },
});

/* 7. Hangman ----------------------------------------------------------------------------------- */
const HANGMAN_MISSES = 7;
interface HangmanState { guessed: string[]; hints: string[]; over: boolean }
export const hangman = engine({
  content: clued,
  move: z.union([
    z.object({ type: z.literal("letter"), letter: z.string().toUpperCase().regex(new RegExp(`^[${LETTERS}]$`)) }),
    z.object({ type: z.literal("hint") }),
    giveUp,
  ]),
  init: (): HangmanState => ({ guessed: [], hints: [], over: false }),
  apply(c, s, m) {
    if (m.type === "giveUp") return { state: { ...s, over: true }, feedback: {} };
    const hidden = [...new Set(c.word)].filter((l) => !s.guessed.includes(l));
    if (m.type === "hint" && s.hints.length >= 1) throw new InvalidMove("You've already used your hint.");
    const letter = m.type === "hint" ? hidden[0] : m.letter;
    if (s.guessed.includes(letter)) throw new InvalidMove("You've already tried that letter.");
    const guessed = [...s.guessed, letter];
    const misses = guessed.filter((l) => !c.word.includes(l)).length;
    const over = [...c.word].every((l) => guessed.includes(l)) || misses >= HANGMAN_MISSES;
    return {
      state: { guessed, hints: m.type === "hint" ? [...s.hints, letter] : s.hints, over },
      feedback: { letter, correct: c.word.includes(letter) },
    };
  },
  view(c, s) {
    const misses = s.guessed.filter((l) => !c.word.includes(l));
    return {
      alphabet: c.alphabet, definition: c.definition, slots: [...c.word].map((l) => (s.guessed.includes(l) ? l : null)), answer: s.over ? c.word : null,
      right: s.guessed.filter((l) => c.word.includes(l)), wrong: misses, attemptsLeft: HANGMAN_MISSES - misses.length, maxAttempts: HANGMAN_MISSES,
      hintAvailable: s.hints.length === 0, clue: s.hints.length ? c.hint : null,
    };
  },
  result(c, s) {
    if (!s.over) return null;
    const won = [...c.word].every((l) => s.guessed.includes(l));
    const misses = s.guessed.filter((l) => !c.word.includes(l)).length;
    return single(won, won ? 1 - misses * 0.1 : 0, won && misses === 0, s.hints.length, c);
  },
});

/* 8. Word Search ------------------------------------------------------------------------------- */
const cell = z.tuple([z.number().int().min(0), z.number().int().min(0)]);
const wordsearchContent = z.object({
  grid: z.array(letters),
  alphabet,
  words: z.array(clued.extend({ from: cell, to: cell })).min(6).max(12),
}).refine((c) => c.words.every((w) => readLine(c.grid, w.from, w.to) === w.word), "A word is missing from the grid.");
interface WordSearchState { found: { word: string; from: [number, number]; to: [number, number] }[]; hinted: string[]; over: boolean }
export const wordsearch = engine({
  content: wordsearchContent,
  move: z.union([z.object({ type: z.literal("select"), from: cell, to: cell }), z.object({ type: z.literal("hint") }), giveUp]),
  init: (): WordSearchState => ({ found: [], hinted: [], over: false }),
  apply(c, s, m) {
    if (m.type === "giveUp") return { state: { ...s, over: true }, feedback: {} };
    const left = c.words.filter((w) => !s.found.some((f) => f.word === w.word));
    if (m.type === "hint") {
      const w = left.find((x) => !s.hinted.includes(x.word));
      if (!w) throw new InvalidMove("Every remaining word already has a hint.");
      return { state: { ...s, hinted: [...s.hinted, w.word] }, feedback: { word: w.word } };
    }
    const line = readLine(c.grid, m.from, m.to);
    const reversed = line && [...line].reverse().join("");
    const hit = left.find((w) => w.word === line || w.word === reversed);
    if (!hit) return { state: s, feedback: { found: null } };
    const found = [...s.found, { word: hit.word, from: m.from, to: m.to }];
    return { state: { ...s, found, over: found.length === c.words.length }, feedback: { found: hit.word } };
  },
  view: (c, s) => ({
    alphabet: c.alphabet, grid: c.grid, found: s.found, hints: c.words.filter((w) => s.hinted.includes(w.word)).map((w) => ({ word: w.word, cell: w.from })),
    words: c.words.map((w) => ({ word: w.word, clue: w.definition, found: s.found.some((f) => f.word === w.word) })),
    missed: s.over ? c.words.filter((w) => !s.found.some((f) => f.word === w.word)).map(({ word, from, to }) => ({ word, from, to })) : [],
  }),
  result(c, s) {
    if (!s.over) return null;
    const n = c.words.length;
    const won = s.found.length === n;
    return {
      won, score: Math.max(0, s.found.length / n - s.hinted.length * 0.05), correct: s.found.length, incorrect: n - s.found.length,
      hintsUsed: s.hinted.length, perfect: won && !s.hinted.length, bonusXP: 0,
      reviews: c.words.map((w) => ({ prompt: readWord(w.word, c.alphabet), answer: w.definition, explanation: w.hint, correct: s.found.some((f) => f.word === w.word), page: w.page })),
    };
  },
});

// The registry erases each engine's types; content and moves are re-parsed by the engine's own schemas before use.
const all = { millionaire, wordle, crossword, memory, order, connections, hangman, wordsearch, rap, antakshari, spotlie };
export const engineFor = (type: GameType) => all[type] as unknown as GameEngine<unknown, unknown, { type: string }>;
