import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/firebase";
import { buildGame } from "@/lib/games/build";
import { knowledgeSchema } from "@/lib/games/knowledge";
import { alphabetOf, lettersOf, readWord, writtenIn } from "@/lib/games/letters";
import { assemble, batchesOf, forTranslation, localisedItem } from "@/lib/games/localised";
import { phrasesFor } from "@/lib/games/phrases";
import { GAME_TYPES, type GameType } from "@/lib/games/types";
import { heardAs } from "@/lib/games/voice";
import { LANGUAGES } from "@/lib/languages";
import { piecesOf } from "@/lib/services/reading";
import { files, readJson } from "@/lib/storage";
import { bookText } from "./support/book";
import { inScript } from "./support/scripts";
import { emulatorToken, startStack } from "./support/stack";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let stack: Awaited<ReturnType<typeof startStack>>;
const uid = `mitali${Date.now()}`;
async function call(method: string, path: string, body?: unknown): Promise<{ status: number; json: Json }> {
  const res = await fetch(stack.base + path, { method, headers: { Authorization: `Bearer ${emulatorToken(uid)}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
async function ok(...args: Parameters<typeof call>) {
  const r = await call(...args);
  if (r.status !== 200) throw new Error(`${args[0]} ${args[1]} → ${r.status} ${JSON.stringify(r.json)}`);
  return r.json;
}
async function until(path: string, done: (j: Json) => boolean) {
  for (let i = 0; i < 200; i++) {
    const j = await ok("GET", path);
    if (done(j)) return j;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting on ${path}`);
}

describe("letters in Indian scripts", () => {
  it("splits words the way they are written", () => {
    expect(lettersOf("मधुमक्खी")).toEqual(["म", "धु", "म", "क्खी"]);
    expect(lettersOf("क्षेत्र")).toEqual(["क्षे", "त्र"]);
    expect(lettersOf("মৌমাছি")).toEqual(["মৌ", "মা", "ছি"]);
    expect(lettersOf("অক্ষর")).toEqual(["অ", "ক্ষ", "র"]);
    expect(lettersOf("தேனீக்கள்")).toEqual(["தே", "னீ", "க்", "க", "ள்"]);
    expect(lettersOf("తేనెటీగ")).toEqual(["తే", "నె", "టీ", "గ"]);
    expect(lettersOf("ਪੰਜਾਬੀ")).toEqual(["ਪੰ", "ਜਾ", "ਬੀ"]);
  });
  it("gives every letter one stand-in and turns it back", () => {
    const { alphabet, encode } = alphabetOf(["রানী", "মৌমাছি"]);
    expect(encode("মৌমাছি")).toHaveLength(3);
    expect(readWord(encode("মৌমাছি"), alphabet)).toBe("মৌমাছি");
  });
  it("tells a script from English", () => {
    expect(writtenIn("রানী মৌমাছি DNA", "bn")).toBe(true);
    expect(writtenIn("The queen bee", "bn")).toBe(false);
    expect(writtenIn("रानी मधुमक्खी", "en")).toBe(false);
  });
  it("has its own sentences for every language", () => {
    for (const { code } of LANGUAGES.filter((l) => l.code !== "en")) {
      const p = phrasesFor(code);
      for (const s of [p.whatIsIt, p.first, p.next, p.starts("", 3), p.orderTitle, p.orderWhy]) expect(writtenIn(s, code), `${code}: ${s}`).toBe(true);
    }
  });
  it("matches answers spoken in the language", () => {
    expect(heardAs("এটা মৌমাছি", "মৌমাছি")).toBe(0);
    expect(heardAs("এটা ফুল", "মৌমাছি")).toBeNull();
  });
});

describe("splitting text to translate", () => {
  it("keeps paragraphs whole, groups short ones and cuts long ones at a sentence", () => {
    const long = Array(60).fill("A bee flies home with nectar for the hive.").join(" ");
    const pieces = piecesOf(`One.\n\nTwo\nlines.\n\n${long}\n\nLast.`, 1000);
    expect(pieces[0]).toEqual({ text: "One.\nTwo lines.", continues: false });
    expect(pieces.slice(1).map((p) => p.continues)).toEqual([false, true, true, false]);
    expect(pieces.slice(1, -1).map((p) => p.text).join(" ")).toBe(long);
    expect(pieces.every((p) => p.text.length <= 1000 && p.text.endsWith("."))).toBe(true);
  });
});

describe("playing a book in another language", () => {
  let doc: string;
  let first: string;
  beforeAll(async () => {
    stack = await startStack();
    const { documentId, upload } = await ok("POST", "/api/documents/upload", { fileName: "The Bee Year.txt", fileSize: bookText.length });
    await fetch(stack.base + upload.url, { method: upload.method, headers: { ...upload.headers, Authorization: `Bearer ${emulatorToken(uid)}` }, body: bookText });
    await ok("POST", "/api/documents/process", { documentId });
    await until(`/api/documents/${documentId}/status`, (s) => s.processingStatus === "completed");
    doc = documentId;
    first = `${doc}-c001`;
  });
  afterAll(async () => {
    await stack?.stop();
  });

  it("builds all the games in every language", async () => {
    const knowledge = knowledgeSchema.parse(await readJson(files.knowledge(uid, doc, first)));
    for (const { code, name } of LANGUAGES.filter((l) => l.code !== "en")) {
      const made = assemble(batchesOf("Inside the Hive", knowledge).map((b) => ({
        kind: b.kind, items: b.items.flatMap((item) => localisedItem(b.kind, item, inScript(forTranslation(b.kind, item), name), code) ?? []),
      })));
      expect(made.knowledge.questions.map((q) => [q.page, q.quote])).toEqual(knowledge.questions.slice(0, 16).map((q) => [q.page, q.quote]));
      for (const type of GAME_TYPES) for (let variant = 0; variant < 3; variant++) expect(buildGame(type, made.knowledge, `s${variant}`, variant, code), `${type} in ${name}`).not.toBeNull();
    }
  });

  it("refuses items that break a game", async () => {
    const [term] = knowledgeSchema.parse(await readJson(files.knowledge(uid, doc, first))).terms;
    const good = { word: "রানী", definition: "যে মৌমাছি ডিম পাড়ে।", hint: "চাকে একজনই থাকে" };
    expect(localisedItem("terms", term, good, "bn")).toMatchObject({ word: "রানী", definition: "যে মৌমাছি ডিম পাড়ে", quote: term.quote });
    for (const bad of [{ ...good, word: "রানী মৌমাছি" }, { ...good, word: "Queen" }, { ...good, definition: "চাকের রানী যে ডিম পাড়ে" }, { word: "রানী", definition: "The only female", hint: "She lays the eggs" }]) {
      expect(localisedItem("terms", term, bad, "bn")).toBeNull();
    }
  });

  it("makes the games in the chosen language, after an interruption too", async () => {
    stack.services.failNext.add("localise_questions");
    const chosen = await ok("POST", `/api/chapters/${first}/games/language`, { language: "bn" });
    expect(chosen.language).toMatchObject({ original: "en", current: "bn", status: "working" });
    expect(await call("POST", `/api/games/${first}-memory/start`, {})).toMatchObject({ status: 409, json: { error: { code: "games_not_ready" } } });
    const failed = await until(`/api/chapters/${first}`, (c) => c.language.status !== "working");
    expect(failed.language).toMatchObject({ status: "failed", error: expect.stringContaining("credits") });
    const before = stack.services.calls.filter((c) => c === "localise_terms").length;
    await ok("POST", `/api/chapters/${first}/games/generate`);
    const c = await until(`/api/chapters/${first}`, (x) => x.language.status !== "working");
    expect(c.language.status).toBe("ready");
    expect(c.games.map((g: Json) => g.status)).toEqual(GAME_TYPES.map(() => "ready"));
    expect(stack.services.calls.filter((x) => x === "localise_terms").length).toBeLessThan(before + 3); // What was saved wasn't asked for again.
    for (const s of [c.title, c.summary, c.keyConcepts[0].name]) expect(writtenIn(s, "bn")).toBe(true);
  });

  it("shows, speaks and hears the language, without giving answers away", async () => {
    for (const type of GAME_TYPES) {
      const s = await ok("POST", `/api/games/${first}-${type}/start`, {});
      const words: string[] = [];
      const collect = (v: unknown): void => void (typeof v === "string" ? words.push(v) : v && typeof v === "object" && Object.values(v).forEach(collect));
      collect(s.view);
      expect(writtenIn(words.join(" "), "bn"), type).toBe(true);
      if (type === "hangman") expect(Object.keys(s.view.alphabet).length).toBeGreaterThan(8);
    }
    const s = await ok("POST", `/api/games/${first}-antakshari/start`, {});
    stack.services.voiced.length = 0;
    await ok("GET", `/api/games/${first}-antakshari/lines/0?session=${s.sessionId}`);
    expect(stack.services.voiced).toEqual(["bn-IN"]);
    const { rounds } = JSON.parse((await db().doc(`users/${uid}/gameSessions/${s.sessionId}`).get()).data()!.content) as Json;
    stack.services.heard = rounds[0].answer;
    const said = await ok("POST", `/api/games/${first}-antakshari/submit`, { sessionId: s.sessionId, move: { type: "say", audio: Buffer.from("a recording").toString("base64"), format: "m4a" } });
    expect(said.feedback).toMatchObject({ correct: true });
    expect(stack.services.heardIn).toBe("bn-IN transcribe");
  });

  it("plays word games with whole letters, and counts wins in any language toward the chapter", async () => {
    const win = async (type: GameType, moves: (c: Json) => Json[]) => {
      const s = await ok("POST", `/api/games/${first}-${type}/start`, { restart: true });
      const c = JSON.parse((await db().doc(`users/${uid}/gameSessions/${s.sessionId}`).get()).data()!.content) as Json;
      for (const move of moves(c)) await ok("POST", `/api/games/${first}-${type}/submit`, { sessionId: s.sessionId, move });
      return ok("POST", `/api/games/${first}-${type}/complete`, { sessionId: s.sessionId });
    };
    const wordle = await win("wordle", (c) => [{ type: "guess", word: c.word }]);
    expect(wordle).toMatchObject({ won: true, replay: false });
    expect(writtenIn(wordle.reviews[0].answer, "bn")).toBe(true);
    expect((await win("hangman", (c) => [...new Set(c.word as string)].map((letter) => ({ type: "letter", letter })))).won).toBe(true);
    expect((await win("wordsearch", (c) => c.words.map((w: Json) => ({ type: "select", from: w.from, to: w.to })))).won).toBe(true);
    expect((await win("crossword", (c) => [{ type: "fill", cells: Object.fromEntries(c.entries.flatMap((e: Json) => [...e.word].map((l: string, i: number) => [`${e.row + (e.dir === "down" ? i : 0)},${e.col + (e.dir === "across" ? i : 0)}`, l]))) }])).won).toBe(true);

    const bengali = await ok("POST", `/api/games/${first}-memory/start`, {});
    const back = await ok("POST", `/api/chapters/${first}/games/language`, { language: "en" });
    expect(back.language).toMatchObject({ current: "en", status: "ready" });
    expect(back.title).toBe("Inside the Hive");
    expect(back.games.filter((g: Json) => g.completed).map((g: Json) => g.type).sort()).toEqual(["crossword", "hangman", "wordle", "wordsearch"]);
    const english = await ok("POST", `/api/games/${first}-memory/start`, {});
    expect(english.sessionId).not.toBe(bengali.sessionId);
    expect(writtenIn(english.view.cards[0].text, "en")).toBe(true);
  });

  it("translates the text for reading, piece by piece, and shares it with the audio", async () => {
    const count = () => stack.services.calls.filter((c) => c === "translate").length;
    const english = await ok("GET", `/api/chapters/${first}/text`);
    expect(english).toMatchObject({ language: "en", original: "en", status: "ready" });
    stack.services.failNext.add("translate");
    expect(await ok("POST", `/api/chapters/${first}/text/language`, { language: "ta" })).toMatchObject({ language: "ta", status: "working", paragraphs: [] });
    expect(await until(`/api/chapters/${first}/text`, (t) => t.status !== "working")).toMatchObject({ status: "failed", error: expect.any(String) });
    await ok("POST", `/api/chapters/${first}/text/language`, { language: "ta" });
    const tamil = await until(`/api/chapters/${first}/text`, (t) => t.status !== "working");
    expect(tamil).toMatchObject({ status: "ready", language: "ta" });
    expect(tamil.paragraphs).toHaveLength(english.paragraphs.length);
    expect(tamil.paragraphs[0]).toBe(`(ta-IN) ${english.paragraphs[0]}`);

    const before = count();
    await ok("POST", `/api/chapters/${first}/audiobook`, { language: "ta" });
    await until(`/api/audiobooks/${first}-ta/status`, (a) => a.generationStatus === "completed");
    expect(count()).toBe(before);
    // A book has one language, so its games follow the text.
    expect((await until(`/api/chapters/${first}`, (c) => c.language.status !== "working")).language).toMatchObject({ current: "ta", status: "ready" });
    expect((await ok("POST", `/api/chapters/${first}/text/language`, { language: "en" })).paragraphs).toEqual(english.paragraphs);
    expect((await call("POST", `/api/chapters/${first}/text/language`, { language: "fr" })).status).toBe(400);
  });

  it("needs no new work to go back to a language, and starts the next chapter by itself", async () => {
    const count = () => stack.services.calls.filter((c) => c.startsWith("localise_")).length;
    const before = count();
    expect((await ok("POST", `/api/chapters/${first}/games/language`, { language: "bn" })).language.status).toBe("ready");
    expect(count()).toBe(before);
    const second = `${doc}-c002`;
    expect((await call("POST", `/api/chapters/${second}/games/language`, { language: "bn" })).status).toBe(403);
    await db().doc(`users/${uid}/chapterProgress/${second}`).set({ ...(await db().doc(`users/${uid}/chapterProgress/${first}`).get()).data(), chapterId: second, completedGameTypes: [], perfectGameTypes: [] });
    expect((await until(`/api/chapters/${second}`, (c) => c.language.status !== "working")).language).toMatchObject({ current: "bn", status: "ready" });
    expect((await call("POST", `/api/chapters/${first}/games/language`, { language: "fr" })).status).toBe(400);
  });
});
