import { buildCrossword } from "./crossword";
import { engineFor } from "./engines";
import type { ChapterKnowledge } from "./knowledge";
import { alphabetOf, lettersOf, onlyLetters, scriptOf, type Alphabet } from "./letters";
import { phrasesFor } from "./phrases";
import { seeded, shuffle, type Rng } from "./random";
import { normalize } from "./grounding";
import type { GameType } from "./types";
import { buildWordSearch } from "./wordsearch";

const clued = (t: ChapterKnowledge["terms"][number]) => ({ word: t.word, definition: t.definition, hint: t.hint, page: t.page });
/** Rotates through a shuffled list so consecutive variants use different entries. */
const rotate = <T>(items: T[], variant: number, seed: string) => shuffle(items, seeded(`${seed}:pool`))[variant % items.length];

interface Options {
  rng: Rng;
  variant: number;
  seed: string;
  language: string;
  /** Set when the words are made of Indian letters. Those words are shorter, because one letter holds a whole syllable. */
  indian: boolean;
}
const builders: Record<GameType, (k: ChapterKnowledge, options: Options) => unknown> = {
  millionaire(k, { rng }) {
    const levels = ["easy", "medium", "hard", "expert"] as const;
    const left = shuffle(k.questions, rng);
    if (left.length < 10) return null;
    const want = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3];
    // Fill the hardest slots first; when a level runs out, use the closest one.
    const picked = [...want].reverse().map((level) => {
      const at = left.reduce((best, q, i) => {
        const gap = (x: typeof q) => Math.abs(levels.indexOf(x.difficulty) - level);
        return gap(q) < gap(left[best]) ? i : best;
      }, 0);
      return left.splice(at, 1)[0];
    }).sort((a, b) => levels.indexOf(a.difficulty) - levels.indexOf(b.difficulty));
    return {
      questions: picked.map((q, i) => {
        const options = shuffle([q.correct, ...q.distractors], rng);
        return {
          id: `q${i + 1}`, question: q.question, options, answer: options.indexOf(q.correct), explanation: q.explanation,
          hint: q.hint, conceptNote: q.conceptNote, difficulty: q.difficulty, concept: q.concept, page: q.page,
        };
      }),
    };
  },
  wordle(k, { variant, seed, indian }) {
    const pool = k.terms.filter((t) => (indian ? t.word.length >= 3 && t.word.length <= 5 : t.word.length === 5));
    return pool.length ? clued(rotate(pool, variant, seed)) : null;
  },
  hangman(k, { variant, seed, indian }) {
    const long = k.terms.filter((t) => t.word.length >= (indian ? 4 : 6));
    const pool = long.length ? long : k.terms.filter((t) => t.word.length >= (indian ? 3 : 4));
    return pool.length ? clued(rotate(pool, variant, seed)) : null;
  },
  crossword(k, { rng, indian }) {
    const built = buildCrossword(k.terms.map((t) => t.word), rng, { minLength: indian ? 2 : 3 });
    if (!built || built.placements.length < (indian ? 4 : 5)) return null;
    const starts = [...new Set(built.placements.map((p) => p.row * 100 + p.col))].sort((a, b) => a - b);
    return {
      rows: built.rows, cols: built.cols,
      entries: built.placements
        .map((p) => {
          const number = starts.indexOf(p.row * 100 + p.col) + 1;
          return { ...clued(k.terms.find((t) => t.word === p.word)!), id: `${number}${p.dir[0]}`, number, row: p.row, col: p.col, dir: p.dir };
        })
        .sort((a, b) => a.dir.localeCompare(b.dir) || a.number - b.number),
    };
  },
  memory(k, { rng }) {
    if (k.pairs.length < 6) return null;
    const pairs = shuffle(k.pairs, rng).slice(0, k.pairs.length >= 9 ? 9 : 6).map((p) => ({ left: p.left, right: p.right, kind: p.kind, page: p.page }));
    return { pairs, cards: shuffle(pairs.flatMap((_, pair) => [{ pair, side: "left" }, { pair, side: "right" }]), rng) };
  },
  order(k, { rng, variant, language }) {
    const facts = k.facts.filter((f) => f.text.length <= 160).sort((a, b) => a.offset - b.offset);
    const real = k.sequences.length ? k.sequences[variant % k.sequences.length] : null;
    if (!real && facts.length < 4) return null;
    const picks = shuffle(facts, rng).slice(0, 5).sort((a, b) => a.offset - b.offset);
    const base = real
      ? { basis: "sequence", title: real.title, explanation: real.explanation, page: real.page, items: real.items }
      : {
          basis: "chapter-order", title: phrasesFor(language).orderTitle, explanation: phrasesFor(language).orderWhy,
          page: picks[0].page, items: picks.map((p) => p.text),
        };
    let shown = base.items.map((_, i) => i);
    while (shown.every((v, i) => v === i)) shown = shuffle(shown, rng);
    return { ...base, shown };
  },
  connections(k, { rng, variant }) {
    if (!k.connections.length) return null;
    const groups = k.connections[variant % k.connections.length].groups.map((g, i) => ({ ...g, level: i + 1 }));
    return { groups, shown: shuffle(groups.flatMap((g) => g.words), rng) };
  },
  wordsearch(k, { rng, indian }) {
    const terms = shuffle(k.terms.filter((t) => t.word.length >= (indian ? 2 : 4) && t.word.length <= 10), rng);
    // Skip words hidden inside other words, which would give two valid answers.
    const picked = terms.filter((t) => !terms.some((o) => o !== t && (o.word.includes(t.word) || o.word.includes([...t.word].reverse().join(""))))).slice(0, 10);
    if (picked.length < (indian ? 6 : 8)) return null;
    const words = picked.map((t) => t.word);
    const letters = indian ? words.join("") : undefined;
    const built = (indian ? buildWordSearch(words, 8, rng, letters) : null) ?? buildWordSearch(words, 10, rng, letters) ?? buildWordSearch(words, 11, rng, letters);
    return built && { grid: built.grid, words: built.placements.map((p) => ({ ...clued(picked.find((t) => t.word === p.word)!), from: p.from, to: p.to })) };
  },
  rap(k, { rng, variant }) {
    const song = k.raps?.length ? k.raps[variant % k.raps.length] : null;
    if (!song) return null;
    const words = [...new Set([...song.bars.map((b) => b.word), ...shuffle(k.terms.map((t) => t.word), rng)])];
    const said = ` ${song.bars.map((b) => normalize(`${b.setup} ${b.punch}`)).join(" ")} `;
    return {
      title: song.title,
      bars: song.bars.map((b) => {
        const others = shuffle(words.filter((w) => w !== b.word && !said.includes(` ${w.toLowerCase()} `)), rng).slice(0, 3);
        const options = shuffle([b.word, ...others], rng);
        return { setup: b.setup, punch: b.punch, word: b.word, options, answer: options.indexOf(b.word), page: b.page };
      }),
    };
  },
  antakshari(k, { rng, language, indian }) {
    const rounds = riddleRounds(k, rng, language, indian);
    const say = phrasesFor(language);
    if (rounds.length < 6) return null;
    const steps = k.sequences.length ? shuffle(k.sequences, rng)[0] : null;
    if (steps) {
      // One "what comes next" round, near the end so the chain of words isn't broken early.
      const i = Math.floor(rng() * (steps.items.length - 1));
      rounds.splice(-1, 1, {
        kind: "next", clue: `${steps.title}. ${say.first}: ${steps.items[i]}. ${say.next}`,
        hinglish: indian ? null : `${steps.title}. Pehle: ${steps.items[i]}. Iske baad kya hota hai?`,
        answer: steps.items[i + 1], aliases: [], hint: steps.explanation, page: steps.page, link: null,
      });
    }
    return { rounds };
  },
  spotlie(k, { variant }) {
    const story = k.stories?.length ? k.stories[variant % k.stories.length] : null;
    return story && { title: story.title, lines: story.lines.map(({ text, lie, truth, page }) => ({ text, lie, truth, page })) };
  },
};

type Round = { kind: "riddle" | "quote" | "next"; clue: string; hinglish: string | null; answer: string; aliases: string[]; hint: string; page: number; link: string | null };
const proper = (word: string) => word[0] + word.slice(1).toLowerCase();
/** The chapter's own sentence with the word left out, when it is short enough to say and has the word once. */
function blanked(quote: string, word: string): string | null {
  const found = quote.match(new RegExp(`\\b${word}\\b`, "gi"));
  return found?.length === 1 && quote.length <= 170 ? `Finish the line. ${quote.replace(new RegExp(`\\b${word}\\b`, "i"), "____")}` : null;
}
/** The letters that link one answer to the next. Vowel signs don't count, so "रानी" can lead to "नदी". */
const ends = (word: string, indian: boolean) => {
  if (!indian) return [word[0], word.at(-1)!];
  const letters = lettersOf(word);
  return [letters[0][0], letters.at(-1)![0]];
};
function riddleRounds(k: ChapterKnowledge, rng: Rng, language: string, indian: boolean): Round[] {
  const say = phrasesFor(language);
  const riddles = k.riddles ?? [];
  const known = new Set(riddles.map((r) => r.word));
  const pool = [
    ...shuffle(riddles, rng).map((r) => ({ word: r.word, clue: r.clue, hinglish: r.hinglish || null, aliases: r.aliases, page: r.page, quote: r.quote })),
    // Chapters made before the audio games have no riddles, but their word list works as clues.
    ...shuffle(k.terms.filter((t) => !known.has(t.word)), rng).map((t) => ({ word: t.word, clue: `${t.definition}. ${say.whatIsIt}`, hinglish: null, aliases: [], page: t.page, quote: t.quote })),
  ].slice(0, 12);
  // As in Antakshari, start on the letter the last answer ended with whenever a word allows it.
  const chain: typeof pool = [];
  while (pool.length && chain.length < 8) {
    const last = chain.length ? ends(chain.at(-1)!.word, indian)[1] : null;
    const at = Math.max(0, pool.findIndex((x) => ends(x.word, indian)[0] === last));
    chain.push(pool.splice(at, 1)[0]);
  }
  return chain.map((x, i) => {
    const [first] = ends(x.word, indian);
    // The quote stays in the book's language, so it only suits a puzzle in that language.
    const line = i % 4 === 2 && !indian ? blanked(x.quote, x.word) : null;
    const term = k.terms.find((t) => t.word === x.word);
    return {
      kind: line ? "quote" : "riddle", clue: line ?? x.clue, hinglish: line ? null : x.hinglish, answer: proper(x.word), aliases: x.aliases,
      hint: term && !x.clue.startsWith(term.definition) ? term.definition : say.starts(first, indian ? lettersOf(x.word).length : x.word.length), page: x.page,
      link: i && ends(chain[i - 1].word, indian)[1] === first ? first : null,
    };
  });
}

const WORD_GAMES: GameType[] = ["wordle", "crossword", "hangman", "wordsearch"];
/** The letters to offer as keys: those in the puzzle, and for a single hidden word enough others to choose from. */
function keysFor(type: GameType, puzzle: { word?: string; grid?: string[]; entries?: { word: string }[] }, alphabet: Alphabet, rng: Rng): Alphabet {
  if (type === "wordsearch") return onlyLetters(alphabet, puzzle.grid!.join(""));
  if (type === "crossword") return onlyLetters(alphabet, puzzle.entries!.map((e) => e.word).join(""));
  return onlyLetters(alphabet, [...new Set([...puzzle.word!, ...shuffle(Object.keys(alphabet), rng)])].slice(0, 18));
}

/**
 * Builds one playable puzzle, or null when the chapter cannot support this game. Output is always schema-checked.
 * Pass a language for material that was rewritten into it.
 */
export function buildGame(type: GameType, knowledge: ChapterKnowledge, seed: string, variant: number, language = "en"): unknown | null {
  const rng = seeded(`${seed}:${type}:${variant}`);
  const indian = !!scriptOf(language);
  const options = { rng, variant, seed: `${seed}:${type}`, language, indian };
  let raw: unknown;
  if (indian && WORD_GAMES.includes(type)) {
    const { alphabet, encode } = alphabetOf(knowledge.terms.map((t) => t.word));
    const puzzle = builders[type]({ ...knowledge, terms: knowledge.terms.map((t) => ({ ...t, word: encode(t.word) })) }, options) as object | null;
    raw = puzzle && { ...puzzle, alphabet: keysFor(type, puzzle, alphabet, rng) };
  } else raw = builders[type](knowledge, options);
  if (!raw) return null;
  const parsed = engineFor(type).content.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
