import { z } from "zod";
import { LIES } from "./knowledge";
import { InvalidMove, type Clip, type GameEngine } from "./types";
import { heardAs, saidAny, saidMostOf } from "./voice";

const page = z.number().int();
const giveUp = z.object({ type: z.literal("giveUp") });
/** `heard` is what the player said, already turned into text, or what they typed. */
const say = z.object({ type: z.literal("say"), heard: z.string().max(300) });
const engine = <C, S, M>(e: GameEngine<C, S, M>) => e;
/** Speech is misheard sometimes, so an answer that matches nothing gets one more try. */
const TRIES = 2;
const capital = (s: string) => s[0] + s.slice(1).toLowerCase();

/* 9. Concept Rap ------------------------------------------------------------------------------- */
const rapContent = z.object({
  title: z.string(),
  bars: z.array(z.object({ setup: z.string(), punch: z.string(), word: z.string(), options: z.array(z.string()).min(3).max(4), answer: z.number().int(), page })).min(3).max(4),
}).refine((c) => c.bars.every((b) => b.options[b.answer] === b.word && new Set(b.options).size === b.options.length), "An answer is missing from its choices.");
interface RapState { picks: (string | null)[]; tries: number; over: boolean }
export const rap = engine({
  content: rapContent,
  move: z.union([z.object({ type: z.literal("pick"), option: z.number().int().min(0).max(3) }), say, z.object({ type: z.literal("miss") }), giveUp]),
  init: (): RapState => ({ picks: [], tries: 0, over: false }),
  apply(c, s, m) {
    if (m.type === "giveUp") return { state: { ...s, over: true }, feedback: {} };
    const bar = c.bars[s.picks.length];
    let pick: string | null = null;
    if (m.type === "pick") {
      pick = bar.options[m.option] ?? null;
      if (!pick) throw new InvalidMove("Choose one of the words.");
    } else if (m.type === "say") {
      const close = bar.options.map((o) => ({ o, gap: heardAs(m.heard, o) })).filter((x) => x.gap !== null).sort((a, b) => a.gap! - b.gap!);
      pick = close[0]?.o ?? null;
      if (!pick && s.tries + 1 < TRIES) return { state: { ...s, tries: s.tries + 1 }, feedback: { retry: true, heard: m.heard } };
    }
    const picks = [...s.picks, pick];
    return {
      state: { picks, tries: 0, over: picks.length === c.bars.length },
      feedback: { correct: pick === bar.word, word: bar.word, ...(m.type === "say" && { heard: m.heard }) },
    };
  },
  view: (c, s) => ({
    title: c.title, current: s.picks.length, total: c.bars.length,
    bars: c.bars.map((b, i) => {
      const done = s.over || i < s.picks.length;
      return { setup: b.setup, punch: b.punch, options: b.options, word: done ? b.word : null, correct: i < s.picks.length ? s.picks[i] === b.word : null };
    }),
  }),
  result(c, s) {
    if (!s.over) return null;
    const right = s.picks.map((p, i) => p === c.bars[i].word);
    const correct = right.filter(Boolean).length;
    const n = c.bars.length;
    return {
      won: s.picks.length === n && correct >= n - 1, score: correct / n, correct, incorrect: s.picks.length - correct, hintsUsed: 0, perfect: correct === n, bonusXP: correct * 5,
      reviews: right.map((ok, i) => ({ prompt: `${c.bars[i].setup}, ${c.bars[i].punch} …`, answer: capital(c.bars[i].word), explanation: "", correct: ok, page: c.bars[i].page })),
    };
  },
  clip(c, s, key): Clip | null {
    // The finished rap, answers included, is the reward for reaching the end.
    if (key === "full") return s.over ? { voice: "rapper", text: c.bars.map((b) => `${b.setup}, ${b.punch} ${b.word.toLowerCase()}!`).join(" ") } : null;
    const bar = /^\d$/.test(key) ? c.bars[Number(key)] : undefined;
    return bar ? { voice: "rapper", text: `${bar.setup}, ${bar.punch}…` } : null;
  },
  keyterms: (c) => [...new Set(c.bars.flatMap((b) => b.options))].map(capital),
});

/* 10. Audio Antakshari ------------------------------------------------------------------------- */
const MAX_WRONG = 3;
/** The longest streak that still raises the reward and the tempo. */
const TOP_STREAK = 4;
const antakshariContent = z.object({
  rounds: z.array(z.object({
    kind: z.enum(["riddle", "quote", "next"]), clue: z.string(), hinglish: z.string().nullable(), answer: z.string(), aliases: z.array(z.string()), hint: z.string(), page,
    /** The first letter, when this answer starts with the letter the last one ended on. */
    link: z.string().nullable(),
  })).min(6).max(10),
});
interface AntakshariState { results: boolean[]; tries: number; hints: number[]; over: boolean }
const streakOf = (results: boolean[]) => results.length - 1 - results.lastIndexOf(false);
/** The running streak at each right answer, up to the cap, and 0 for a wrong one. */
const multipliers = (results: boolean[]) => results.map((ok, i) => (ok ? Math.min(TOP_STREAK, streakOf(results.slice(0, i + 1))) : 0));
export const antakshari = engine({
  content: antakshariContent,
  move: z.union([say, z.object({ type: z.literal("hint") }), z.object({ type: z.literal("miss") }), giveUp]),
  init: (): AntakshariState => ({ results: [], tries: 0, hints: [], over: false }),
  apply(c, s, m) {
    if (m.type === "giveUp") return { state: { ...s, over: true }, feedback: {} };
    const at = s.results.length;
    const r = c.rounds[at];
    if (m.type === "hint") {
      if (s.hints.includes(at)) throw new InvalidMove("You've already used the hint for this one.");
      return { state: { ...s, hints: [...s.hints, at] }, feedback: { hint: r.hint } };
    }
    const correct = m.type === "say" && (r.kind === "next" ? saidMostOf(m.heard, r.answer) : saidAny(m.heard, [r.answer, ...r.aliases]));
    if (m.type === "say" && !correct && s.tries + 1 < TRIES) return { state: { ...s, tries: s.tries + 1 }, feedback: { retry: true, heard: m.heard } };
    const results = [...s.results, correct];
    return {
      state: { ...s, results, tries: 0, over: results.length === c.rounds.length || results.filter((x) => !x).length >= MAX_WRONG },
      feedback: { correct, answer: r.answer, streak: streakOf(results), ...(m.type === "say" && { heard: m.heard }) },
    };
  },
  view(c, s) {
    const at = s.results.length;
    const r = s.over ? undefined : c.rounds[at];
    const wrong = s.results.filter((x) => !x).length;
    return {
      number: at + 1, total: c.rounds.length, results: s.results, streak: streakOf(s.results), topStreak: TOP_STREAK, chancesLeft: MAX_WRONG - wrong,
      hasHinglish: c.rounds.filter((x) => x.hinglish).length * 2 >= c.rounds.length,
      chain: c.rounds.slice(0, at).map((x) => x.answer),
      round: r ? { kind: r.kind, clue: r.clue, hinglish: r.hinglish, link: r.link, hint: s.hints.includes(at) ? r.hint : null } : null,
    };
  },
  result(c, s) {
    if (!s.over) return null;
    const n = c.rounds.length;
    const correct = s.results.filter(Boolean).length;
    const wrong = s.results.length - correct;
    return {
      won: s.results.length === n && wrong < MAX_WRONG, score: correct / n, correct, incorrect: wrong, hintsUsed: s.hints.length, perfect: correct === n && !s.hints.length,
      bonusXP: multipliers(s.results).reduce((sum, x) => sum + x * 3, 0),
      reviews: s.results.map((ok, i) => ({ prompt: c.rounds[i].clue, answer: c.rounds[i].answer, explanation: "", correct: ok, page: c.rounds[i].page })),
    };
  },
  clip(c, _s, key): Clip | null {
    const [, n, hinglish] = /^(\d{1,2})(h?)$/.exec(key) ?? [];
    const r = n ? c.rounds[Number(n)] : undefined;
    if (!r) return null;
    if (hinglish && r.hinglish) return { voice: "host", text: r.hinglish, hinglish: true };
    return { voice: "host", text: r.clue.replace("____", "… blank …") };
  },
  keyterms: (c) => c.rounds.filter((r) => r.kind !== "next").flatMap((r) => [r.answer, ...r.aliases]).slice(0, 50),
});

/* 11. Spot the Lie ----------------------------------------------------------------------------- */
const WRONG_BUZZES = 3;
const spotlieContent = z.object({
  title: z.string(),
  lines: z.array(z.object({ text: z.string(), lie: z.boolean(), truth: z.string(), page })).min(7).max(12),
}).refine((c) => c.lines.filter((l) => l.lie).length === LIES, "The story needs exactly three lies.");
interface SpotlieState { buzzes: number[]; over: boolean }
export const spotlie = engine({
  content: spotlieContent,
  move: z.union([z.object({ type: z.literal("buzz"), line: z.number().int().min(0) }), z.object({ type: z.literal("finish") }), giveUp]),
  init: (): SpotlieState => ({ buzzes: [], over: false }),
  apply(c, s, m) {
    if (m.type !== "buzz") return { state: { ...s, over: true }, feedback: {} };
    const line = c.lines[m.line];
    if (!line) throw new InvalidMove("That line isn't in this story.");
    if (s.buzzes.includes(m.line)) throw new InvalidMove("You've already buzzed on that line.");
    const buzzes = [...s.buzzes, m.line];
    const hits = buzzes.map((i) => c.lines[i].lie);
    const caught = hits.filter(Boolean).length;
    return {
      state: { buzzes, over: caught === LIES || hits.length - caught >= WRONG_BUZZES },
      feedback: { correct: line.lie, truth: line.lie ? line.truth : null, streak: streakOf(hits) },
    };
  },
  view(c, s) {
    const hits = s.buzzes.map((i) => c.lines[i].lie);
    const caught = hits.filter(Boolean).length;
    return {
      title: c.title, lies: LIES, caught, streak: streakOf(hits), chancesLeft: WRONG_BUZZES - (hits.length - caught),
      lines: c.lines.map((l, i) => {
        const buzzed = s.buzzes.includes(i);
        const shown = l.lie && (buzzed || s.over);
        return { text: l.text, mark: buzzed ? (l.lie ? "caught" : "wrong") : shown ? "missed" : null, truth: shown ? l.truth : null };
      }),
    };
  },
  result(c, s) {
    if (!s.over) return null;
    const hits = s.buzzes.map((i) => c.lines[i].lie);
    const correct = hits.filter(Boolean).length;
    const wrong = hits.length - correct;
    return {
      won: correct >= LIES - 1 && wrong < WRONG_BUZZES, score: Math.max(0, correct / LIES - wrong * 0.1), correct, incorrect: LIES - correct + wrong, hintsUsed: 0,
      perfect: correct === LIES && !wrong,
      // Catching lies in a row pays 5, then 10, then 15.
      bonusXP: multipliers(hits).reduce((sum, x) => sum + x * 5, 0),
      reviews: c.lines.flatMap((l, i) => (l.lie ? [{ prompt: `“${l.text}”`, answer: l.truth, explanation: "", correct: s.buzzes.includes(i), page: l.page }] : [])),
    };
  },
  clip(c, _s, key): Clip | null {
    const line = /^\d{1,2}$/.test(key) ? c.lines[Number(key)] : undefined;
    return line ? { voice: "narrator", text: line.text } : null;
  },
});
