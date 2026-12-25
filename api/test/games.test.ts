import { describe, expect, it } from "vitest";
import { buildCrossword, verifyCrossword } from "@/lib/games/crossword";
import { crossword, connections, hangman, markGuess, memory, millionaire, order, wordle, wordsearch } from "@/lib/games/engines";
import { SourceText } from "@/lib/games/grounding";
import { advance, newCycle, nextGame, type GameQueue } from "@/lib/games/queue";
import { seeded } from "@/lib/games/random";
import { gameXP, levelFor, levelStart, nextStreak } from "@/lib/games/rewards";
import { GAME_TYPES, type GameResult, type GameType } from "@/lib/games/types";
import { buildWordSearch, readLine } from "@/lib/games/wordsearch";

const WORDS = ["QUEEN", "DRONE", "BROOD", "LARVA", "HONEY", "NURSE", "GUARD", "COLONY", "HEXAGON", "BUILDER", "FORAGER", "CLUSTER"];

describe("puzzle builders", () => {
  it("always produces valid crosswords", () => {
    for (let i = 0; i < 60; i++) {
      const c = buildCrossword(WORDS, seeded(`c${i}`))!;
      expect(c.placements.length).toBeGreaterThanOrEqual(5);
      expect(verifyCrossword(c.rows, c.cols, c.placements)).toBe(true);
    }
  });
  it("rejects crosswords with clashes, strays or islands", () => {
    expect(verifyCrossword(5, 5, [{ word: "CAT", row: 0, col: 0, dir: "across" }, { word: "DOG", row: 0, col: 0, dir: "down" }])).toBe(false);
    expect(verifyCrossword(5, 5, [{ word: "CAT", row: 0, col: 0, dir: "across" }, { word: "DOG", row: 1, col: 0, dir: "across" }])).toBe(false);
    expect(verifyCrossword(5, 5, [{ word: "CAT", row: 0, col: 0, dir: "across" }, { word: "DOG", row: 4, col: 0, dir: "across" }])).toBe(false);
  });
  it("hides every word search word where it says", () => {
    for (let i = 0; i < 60; i++) {
      const w = buildWordSearch(WORDS.slice(0, 10), 10, seeded(`w${i}`))!;
      for (const p of w.placements) expect(readLine(w.grid, p.from, p.to)).toBe(p.word);
    }
  });
});

describe("grounding", () => {
  const s = new SourceText("Bees store honey.\nThe queen lays up to a thousand eggs in a single summer day, and nobody helps her.", [{ number: 4, start: 0 }, { number: 5, start: 18 }]);
  it("finds quotes despite case, line breaks and punctuation", () => {
    expect(s.pageAt(s.locate("bees STORE honey, the queen"))).toBe(4);
    expect(s.pageAt(s.locate("up to a thousand eggs"))).toBe(5);
  });
  it("rejects invented quotes", () => expect(s.locate("The queen flies to the moon every single winter night")).toBe(-1));
});

describe("game queue", () => {
  it("plays every game each cycle and never repeats one across the boundary", () => {
    const rng = seeded("queue");
    let q: GameQueue = newCycle(null, rng);
    let last: GameType | null = null;
    const counts = Object.fromEntries(GAME_TYPES.map((g) => [g, 0]));
    for (let cycle = 0; cycle < 300; cycle++) {
      const seen = new Set<string>();
      for (let i = 0; i < GAME_TYPES.length; i++) {
        const g = nextGame(q, [...GAME_TYPES])!;
        expect(g).not.toBe(last);
        seen.add(g);
        counts[g]++;
        last = g;
        q = advance(q, g, [...GAME_TYPES], rng);
      }
      expect(seen.size).toBe(GAME_TYPES.length);
    }
    expect(new Set(Object.values(counts))).toEqual(new Set([300]));
  });
  it("ignores replays and skips unavailable games", () => {
    const q = advance(newCycle(null, seeded("a")), "wordle", [...GAME_TYPES]);
    expect(advance(q, "wordle", [...GAME_TYPES])).toBe(q);
    expect(nextGame({ ...q, gameOrder: ["order", "memory"], done: [] }, ["memory"])).toBe("memory");
  });
});

describe("rewards", () => {
  const result = (r: Partial<GameResult>): GameResult => ({ won: true, score: 1, correct: 1, incorrect: 0, hintsUsed: 0, perfect: false, bonusXP: 0, reviews: [], ...r });
  const total = (r: GameResult, first: boolean) => gameXP(r, first).reduce((n, a) => n + a.xp, 0);
  it("follows the XP table", () => {
    expect(total(result({ hintsUsed: 1 }), true)).toBe(20);
    expect(total(result({ perfect: true }), true)).toBe(45);
  });
  it("pays nothing for replays or losses", () => {
    expect(total(result({ perfect: true, bonusXP: 230 }), false)).toBe(0);
    expect(total(result({ won: false, bonusXP: 60 }), true)).toBe(0);
  });
  it("keeps levels and streaks consistent", () => {
    for (let l = 1; l < 40; l++) {
      expect(levelFor(levelStart(l))).toBe(l);
      if (l > 1) expect(levelFor(levelStart(l) - 1)).toBe(l - 1);
    }
    expect(nextStreak(4, "2026-02-28", "2026-03-01")).toBe(5);
    expect(nextStreak(4, "2026-02-27", "2026-03-01")).toBe(1);
    expect(nextStreak(4, "2026-03-01", "2026-03-01")).toBe(4);
  });
});

describe("game rules", () => {
  const clue = { definition: "d", hint: "h", page: 1 };
  it("marks repeated Wordle letters correctly", () => {
    expect(markGuess("QUEEN", "EERIE")).toEqual(["present", "present", "absent", "absent", "absent"]);
    expect(markGuess("LARVA", "LLAMA")).toEqual(["correct", "absent", "present", "absent", "correct"]);
  });
  it("Wordle ends after six misses and hides the answer until then", () => {
    const c = { word: "QUEEN", ...clue };
    let s = wordle.init(c);
    for (const w of ["AAAAA", "BBBBB", "CCCCC", "DDDDD", "FFFFF"]) s = wordle.apply(c, s, { type: "guess", word: w }).state;
    expect(JSON.stringify(wordle.view(c, s))).not.toContain("QUEEN");
    expect(() => wordle.apply(c, s, { type: "guess", word: "AAAAA" })).toThrow();
    s = wordle.apply(c, s, { type: "guess", word: "GGGGG" }).state;
    expect(wordle.result(c, s)?.won).toBe(false);
  });
  it("Millionaire ends on the third wrong answer and pays by difficulty", () => {
    const q = { question: "?", options: ["a", "b", "c", "d"], answer: 2, explanation: "", hint: "", conceptNote: "", difficulty: "easy", concept: "x", page: 1 };
    const c = { questions: Array.from({ length: 10 }, (_, i) => ({ ...q, id: `q${i}` })) };
    let s = millionaire.init(c);
    const { feedback } = millionaire.apply(c, s, { type: "lifeline", name: "fifty" });
    expect(feedback.removed).toHaveLength(2);
    expect(feedback.removed).not.toContain(2);
    for (let i = 0; i < 10; i++) s = millionaire.apply(c, s, { type: "answer", option: 2 }).state;
    expect(millionaire.result(c, s)).toMatchObject({ won: true, perfect: true, bonusXP: 230 });
    s = millionaire.init(c);
    for (let i = 0; i < 3; i++) s = millionaire.apply(c, s, { type: "answer", option: 0 }).state;
    expect(millionaire.result(c, s)).toMatchObject({ won: false, correct: 0 });
  });
  it("Hangman allows six misses and loses on the seventh", () => {
    const c = { word: "QUEEN", ...clue };
    let s = hangman.init(c);
    for (const letter of "ABCDFG") s = hangman.apply(c, s, { type: "letter", letter }).state;
    expect(hangman.result(c, s)).toBeNull();
    expect(hangman.result(c, hangman.apply(c, s, { type: "letter", letter: "H" }).state)?.won).toBe(false);
    for (const letter of "QUEN") s = hangman.apply(c, s, { type: "letter", letter }).state;
    expect(hangman.result(c, s)?.won).toBe(true);
  });
  it("Connections reports one away and ends after four mistakes", () => {
    const groups = [0, 1, 2, 3].map((g) => ({ category: `c${g}`, words: [0, 1, 2, 3].map((i) => `w${g}${i}`), explanation: "", level: g + 1 }));
    const c = { groups, shown: groups.flatMap((g) => g.words) };
    let s = connections.init(c);
    const near = connections.apply(c, s, { type: "group", words: ["w00", "w01", "w02", "w10"] });
    expect(near.feedback).toMatchObject({ correct: false, oneAway: true });
    s = near.state;
    expect(() => connections.apply(c, s, { type: "group", words: ["w10", "w02", "w01", "w00"] })).toThrow();
    for (const w of ["w11", "w12", "w13"]) s = connections.apply(c, s, { type: "group", words: ["w00", "w01", "w02", w] }).state;
    expect(connections.result(c, s)?.won).toBe(false);
    expect(connections.content.safeParse({ groups: [groups[0], groups[0], groups[2], groups[3]], shown: c.shown }).success).toBe(false);
  });
  it("Memory only matches true pairs", () => {
    const c = {
      pairs: Array.from({ length: 6 }, (_, i) => ({ left: `l${i}`, right: `r${i}`, kind: "k", page: 1 })),
      cards: Array.from({ length: 12 }, (_, i) => ({ pair: i >> 1, side: (i % 2 ? "right" : "left") as "left" | "right" })),
    };
    let s = memory.init(c);
    expect(memory.apply(c, s, { type: "flip", a: 0, b: 2 }).feedback.match).toBe(false);
    expect(() => memory.apply(c, s, { type: "flip", a: 0, b: 0 })).toThrow();
    for (let i = 0; i < 6; i++) s = memory.apply(c, s, { type: "flip", a: i * 2, b: i * 2 + 1 }).state;
    expect(memory.result(c, s)).toMatchObject({ won: true, perfect: true });
  });
  it("Order It scores positions and does not leak the answer through card ids", () => {
    const c = { title: "t", explanation: "e", page: 1, basis: "sequence" as const, items: ["a", "b", "c", "d"], shown: [2, 0, 3, 1] };
    const s = order.init(c);
    expect(order.view(c, s).cards).toEqual([{ id: 0, text: "c" }, { id: 1, text: "a" }, { id: 2, text: "d" }, { id: 3, text: "b" }]);
    expect(order.apply(c, s, { type: "submit", order: [1, 3, 0, 2] }).feedback.correct).toBe(true);
    expect(order.apply(c, s, { type: "submit", order: [1, 3, 2, 0] }).feedback.right).toEqual([true, true, false, false]);
  });
  it("Crossword finishes when filled in and counts reveals as hints", () => {
    const built = buildCrossword(WORDS, seeded("x"))!;
    const c = { rows: built.rows, cols: built.cols, entries: built.placements.map((p, i) => ({ ...p, ...clue, id: `e${i}`, number: i + 1 })) };
    const s = crossword.init(c);
    expect(crossword.content.safeParse(c).success).toBe(true);
    const cells: Record<string, string> = {};
    for (const p of built.placements) [...p.word].forEach((l, i) => (cells[`${p.row + (p.dir === "down" ? i : 0)},${p.col + (p.dir === "across" ? i : 0)}`] = l));
    expect(JSON.stringify(crossword.view(c, s))).not.toContain(built.placements[0].word);
    expect(crossword.result(c, crossword.apply(c, s, { type: "fill", cells }).state)).toMatchObject({ won: true, perfect: true });
    let r = s;
    for (const e of c.entries) r = crossword.apply(c, r, { type: "revealWord", entry: e.id, cells: r.cells }).state;
    expect(crossword.result(c, r)).toMatchObject({ won: true, perfect: false, score: 0 });
  });
  it("Word Search accepts a word dragged in either direction", () => {
    const built = buildWordSearch(WORDS.slice(0, 8), 10, seeded("ws"))!;
    const c = { grid: built.grid, words: built.placements.map((p) => ({ ...p, ...clue })) };
    let s = wordsearch.init(c);
    for (const p of built.placements) s = wordsearch.apply(c, s, { type: "select", from: p.to, to: p.from }).state;
    expect(wordsearch.result(c, s)).toMatchObject({ won: true, perfect: true });
  });
});
