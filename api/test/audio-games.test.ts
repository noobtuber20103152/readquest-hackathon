import { describe, expect, it } from "vitest";
import { antakshari, rap, spotlie } from "@/lib/games/audio-engines";
import { SourceText } from "@/lib/games/grounding";
import { checkedRaps, checkedStories } from "@/lib/games/knowledge";
import { heardAs, saidAny, saidMostOf } from "@/lib/games/voice";
import { bookText } from "./support/book";

describe("hearing an answer", () => {
  it("accepts the word inside a sentence, split, plural or slightly misheard", () => {
    for (const said of ["Queen", "it's the queen!", "umm, queens"]) expect(heardAs(said, "QUEEN")).toBe(0);
    expect(heardAs("honey comb", "HONEYCOMB")).toBe(0);
    expect(heardAs("kolony", "COLONY")).not.toBeNull();
    expect(heardAs("hexagone", "HEXAGON")).not.toBeNull();
    expect(saidAny("woh rani makkhi hai", ["Queen", "rani makkhi"])).toBe(true);
  });
  it("rejects silence and other words", () => {
    for (const said of ["", "...", "drone", "I don't know"]) expect(heardAs(said, "QUEEN")).toBeNull();
    expect(heardAs("nurse", "NECTAR")).toBeNull();
    expect(heardAs("bat", "CAT")).toBeNull();
  });
  it("accepts the gist of a step", () => {
    expect(saidMostOf("the egg hatches and it's a larva", "The egg hatches into a larva")).toBe(true);
    expect(saidMostOf("the queen eats honey", "Workers seal the cell with a wax lid")).toBe(false);
  });
});

describe("Concept Rap", () => {
  const bar = (word: string, others: string[]) => ({ setup: "la la", punch: "da da", word, options: [others[0], word, others[1]], answer: 1, page: 1 });
  const c = { title: "t", bars: [bar("QUEEN", ["DRONE", "NURSE"]), bar("DRONE", ["GUARD", "NURSE"]), bar("HONEY", ["GUARD", "NURSE"]), bar("BROOD", ["GUARD", "NURSE"])] };
  it("takes taps and speech, and hides each word until it is answered", () => {
    let s = rap.init(c);
    expect(rap.view(c, s)).toMatchObject({ current: 0, bars: [{ word: null }, { word: null }, { word: null }, { word: null }] });
    expect(rap.clip!(c, s, "full")).toBeNull();
    expect(rap.clip!(c, s, "0")!.text.toLowerCase()).not.toContain("queen");
    s = rap.apply(c, s, { type: "pick", option: 1 }).state;
    s = rap.apply(c, s, { type: "say", heard: "drone" }).state;
    s = rap.apply(c, s, { type: "say", heard: "honey" }).state;
    const last = rap.apply(c, s, { type: "say", heard: "guard" });
    expect(last.feedback).toMatchObject({ correct: false, word: "BROOD" });
    expect(rap.result(c, last.state)).toMatchObject({ won: true, correct: 3, perfect: false, bonusXP: 15 });
    expect(rap.clip!(c, last.state, "full")!.text).toContain("queen");
  });
  it("gives one more try when nothing was understood, then moves on", () => {
    const one = rap.apply(c, rap.init(c), { type: "say", heard: "mumble" });
    expect(one.feedback.retry).toBe(true);
    const two = rap.apply(c, one.state, { type: "say", heard: "" });
    expect(two.feedback.correct).toBe(false);
    expect(two.state.picks).toHaveLength(1);
  });
  it("loses on two misses", () => {
    let s = rap.init(c);
    for (let i = 0; i < 2; i++) s = rap.apply(c, s, { type: "miss" }).state;
    for (let i = 0; i < 2; i++) s = rap.apply(c, s, { type: "pick", option: 1 }).state;
    expect(rap.result(c, s)?.won).toBe(false);
  });
});

describe("Antakshari", () => {
  const round = (answer: string, extra = {}) => ({ kind: "riddle" as const, clue: `clue`, hinglish: `pehli`, answer, aliases: [] as string[], hint: "h", page: 1, link: null, ...extra });
  const c = { rounds: [round("Queen", { aliases: ["rani"] }), round("Nurse"), round("Egg"), round("Guard"), round("Drone"), round("x", { kind: "next", answer: "Workers seal the cell with a wax lid" })] };
  it("pays more as the streak grows, and resets it on a miss", () => {
    let s = antakshari.init(c);
    s = antakshari.apply(c, s, { type: "say", heard: "rani" }).state;
    s = antakshari.apply(c, s, { type: "say", heard: "nurse" }).state;
    expect(antakshari.view(c, s)).toMatchObject({ streak: 2, chain: ["Queen", "Nurse"], round: { clue: "clue" } });
    s = antakshari.apply(c, s, { type: "miss" }).state;
    expect(antakshari.view(c, s)).toMatchObject({ streak: 0, chancesLeft: 2 });
    for (const heard of ["guard", "drone", "they seal the cell with wax"]) s = antakshari.apply(c, s, { type: "say", heard }).state;
    expect(antakshari.result(c, s)).toMatchObject({ won: true, correct: 5, bonusXP: 3 * (1 + 2 + 1 + 2 + 3) });
  });
  it("ends on the third miss", () => {
    let s = antakshari.init(c);
    for (let i = 0; i < 3; i++) s = antakshari.apply(c, s, { type: "miss" }).state;
    expect(antakshari.result(c, s)?.won).toBe(false);
  });
  it("speaks either language", () => {
    const s = antakshari.init(c);
    expect(antakshari.clip!(c, s, "0h")).toMatchObject({ text: "pehli", hinglish: true });
    expect(antakshari.clip!(c, s, "0")!.text).toBe("clue");
    expect(antakshari.clip!(c, s, "99")).toBeNull();
  });
});

describe("Spot the Lie", () => {
  const c = { title: "t", lines: Array.from({ length: 9 }, (_, i) => ({ text: `line ${i}`, lie: [2, 5, 8].includes(i), truth: [2, 5, 8].includes(i) ? `truth ${i}` : "", page: 1 })) };
  it("never says which lines are lies until they are caught or the story is over", () => {
    const s = spotlie.init(c);
    expect(JSON.stringify(spotlie.view(c, s))).not.toMatch(/truth \d|"lie":|missed/);
    const hit = spotlie.apply(c, s, { type: "buzz", line: 2 });
    expect(hit.feedback).toMatchObject({ correct: true, truth: "truth 2", streak: 1 });
    expect(JSON.stringify(spotlie.view(c, hit.state))).not.toMatch(/truth [58]/);
    expect(() => spotlie.apply(c, hit.state, { type: "buzz", line: 2 })).toThrow();
    const end = spotlie.apply(c, hit.state, { type: "finish" }).state;
    expect(spotlie.result(c, end)).toMatchObject({ won: false, correct: 1, incorrect: 2 });
  });
  it("pays a rising streak, and ends after three wrong buzzes", () => {
    let s = spotlie.init(c);
    for (const line of [2, 5, 8]) s = spotlie.apply(c, s, { type: "buzz", line }).state;
    expect(spotlie.result(c, s)).toMatchObject({ won: true, perfect: true, bonusXP: 30, score: 1 });
    s = spotlie.init(c);
    for (const line of [0, 1, 3]) s = spotlie.apply(c, s, { type: "buzz", line }).state;
    expect(spotlie.result(c, s)).toMatchObject({ won: false, score: 0 });
  });
});

describe("checking what the AI wrote for the voice", () => {
  const source = new SourceText(bookText, [{ number: 1, start: 0 }]);
  const quote = "a drone has only one purpose, which is to mate with a queen from another hive";
  it("drops bars that give an answer away or aren't in the chapter", () => {
    const bar = (word: string, setup = "one two three") => ({ setup, punch: "four five six", word, quote });
    const good = checkedRaps([{ title: "x", bars: [bar("QUEEN"), bar("DRONE"), bar("HONEY"), bar("ROBOT")] }], source, "en");
    expect(good.items[0].bars.map((b) => b.word)).toEqual(["QUEEN", "DRONE", "HONEY"]);
    expect(checkedRaps([{ title: "x", bars: [bar("QUEEN"), bar("DRONE", "the queen is here"), bar("HONEY")] }], source, "en").items).toEqual([]);
    expect(checkedRaps("nonsense", source, "en").items).toEqual([]);
  });
  it("only keeps stories with exactly three corrected lies", () => {
    const line = (i: number, lie = false, truth = lie ? "the truth" : "") => ({ text: `statement ${i}`, lie, truth, quote });
    const story = (lies: number[]) => [{ title: "x", lines: Array.from({ length: 9 }, (_, i) => line(i, lies.includes(i))) }];
    expect(checkedStories(story([2, 4, 7]), source).items).toHaveLength(1);
    expect(checkedStories(story([2, 4]), source).items).toEqual([]);
    expect(checkedStories(story([0, 4, 7]), source).items).toEqual([]);
    expect(checkedStories([{ title: "x", lines: Array.from({ length: 9 }, (_, i) => line(i, [2, 4, 7].includes(i), "")) }], source).items).toEqual([]);
  });
});
