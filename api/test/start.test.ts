import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/firebase";
import { buildGame } from "@/lib/games/build";
import { knowledgeSchema } from "@/lib/games/knowledge";
import { GAME_TYPES } from "@/lib/games/types";
import book from "@/lib/sample/bee-year.json";
import { speechParts, splitForSpeech } from "@/lib/services/audiobooks";
import { winsNeeded } from "@/lib/services/progress";
import { sameParagraph } from "@/lib/services/reading";
import { bookText } from "./support/book";
import { emulatorToken, startStack } from "./support/stack";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let stack: Awaited<ReturnType<typeof startStack>>;
const uid = `nila${Date.now()}`;
async function call(method: string, path: string, body?: unknown, who = uid): Promise<{ status: number; json: Json }> {
  const res = await fetch(stack.base + path, { method, headers: { Authorization: `Bearer ${emulatorToken(who)}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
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
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting on ${path}`);
}

describe("rules", () => {
  it("asks for five wins, or every game when there are fewer", () => {
    expect([4, 5, 11].map(winsNeeded)).toEqual([4, 5, 5]);
  });
  it("ships a sample book whose games all work, replays included", () => {
    for (const c of book.chapters) {
      const knowledge = knowledgeSchema.parse(c.knowledge);
      for (const type of GAME_TYPES) for (let variant = 0; variant < 3; variant++) expect(buildGame(type, knowledge, "s", variant), `${c.title} ${type}`).not.toBeNull();
      for (const q of knowledge.questions) expect(c.chapter.text).toContain(q.quote);
    }
  });
  it("knows where each paragraph starts in a recording", () => {
    const text = `A title\n\nFirst one. ${"More words here. ".repeat(12)}\n\nSecond\nparagraph.`;
    const parts = speechParts(text, 100);
    expect(parts.map((p) => p.text)).toEqual(splitForSpeech(text, 100));
    expect(parts[0].marks).toEqual([{ paragraph: 0, at: 0 }, { paragraph: 1, at: 8 }]);
    const last = parts.at(-1)!;
    expect(last.text.slice(last.marks.at(-1)!.at)).toBe("Second paragraph.");
  });
  it("finds the same paragraph in a translation, even when its line breaks changed", () => {
    const text = ["a", "b", "c", "d"].map((l) => l.repeat(400)).join("\n\n"); // Two pieces of two paragraphs.
    const same = (translated: string[]) => [0, 1, 2, 3].map((p) => sameParagraph(text, 1000, translated, p));
    expect(same(["A\nB", "C\nD"])).toEqual([0, 1, 2, 3]);
    expect(same(["A B", "C\nD"])).toEqual([0, 0, 1, 2]);
    expect(same(["A\nB"])).toEqual([0, 1, 1, 1]); // Not all translated yet.
  });
});

describe("a new reader", () => {
  beforeAll(async () => {
    stack = await startStack();
  });
  afterAll(async () => {
    await stack?.stop();
  });
  let sample: string;
  let chapter: string;

  it("finds a sample book waiting, made without asking the AI for anything", async () => {
    const home = await ok("GET", "/api/users/me/dashboard");
    expect(home.adventure).toMatchObject({ documentTitle: "The Bee Year", sample: true, wins: 0, gamesNeeded: 5, started: false, finished: false });
    expect(home.dailyQuest.tasks).toHaveLength(3);
    expect(home.revision).toEqual({ count: 0, ideas: [] });
    expect(stack.services.calls.filter((c) => !["embed", "vector"].includes(c))).toEqual([]);
    sample = home.adventure.documentId;
    chapter = home.adventure.chapterId;
    expect((await ok("GET", `/api/documents/${sample}/chapters`)).chapters.map((c: Json) => [c.status, c.gamesNeeded, c.totalGames])).toEqual([["unlocked", 5, 11], ["locked", 5, 11]]);
    for (const type of GAME_TYPES) expect((await ok("POST", `/api/games/${chapter}-${type}/start`, {})).gameType).toBe(type);
    // Someone else's copy is their own.
    expect((await ok("GET", "/api/users/me/dashboard", undefined, `${uid}b`)).adventure.documentId).not.toBe(sample);
  });

  it("keeps one language for each book, and leaves it alone when only the app changes", async () => {
    await ok("PATCH", "/api/users/me", { language: "hi" }); // Sent by an app from before the two were separate.
    expect((await ok("GET", `/api/chapters/${chapter}`)).language.current).toBe("en");
    expect((await ok("GET", `/api/chapters/${chapter}/text`)).language).toBe("en");
    await ok("POST", `/api/documents/${sample}/language`, { language: "hi" });
    expect((await ok("GET", `/api/chapters/${chapter}`)).language.current).toBe("hi");
    expect((await ok("GET", `/api/chapters/${chapter}/text`)).language).toBe("hi");
    expect((await ok("GET", `/api/chapters/${chapter}/audiobook`)).preferred).toBe("hi");
    await until(`/api/chapters/${chapter}`, (c) => c.language.status === "ready");
    await until(`/api/chapters/${chapter}/text`, (c) => c.status === "ready");
    await ok("POST", `/api/documents/${sample}/language`, { language: "en" });
    expect((await ok("GET", `/api/chapters/${chapter}`)).language.current).toBe("en");
    expect((await call("POST", `/api/documents/${sample}/language`, { language: "fr" })).status).toBe(400);
    expect((await call("POST", `/api/documents/${sample}/language`, { language: "hi" }, "mallory")).status).toBe(404);
  });

  it("remembers the place in the text, in any language", async () => {
    const { paragraphs, paragraph } = await ok("GET", `/api/chapters/${chapter}/text`);
    expect(paragraph).toBe(0);
    await ok("PUT", `/api/chapters/${chapter}/text/position`, { paragraph: 3, of: paragraphs.length });
    expect((await ok("GET", `/api/chapters/${chapter}/text`)).paragraph).toBe(3);
    expect((await ok("GET", `/api/chapters/${chapter}`)).readPercent).toBe(Math.round((3 / paragraphs.length) * 100));
    await ok("PUT", `/api/chapters/${chapter}/text/position`, { paragraph: 1, of: paragraphs.length });
    expect((await ok("GET", `/api/chapters/${chapter}`)).readPercent).toBe(Math.round((3 / paragraphs.length) * 100)); // Going back undoes nothing.
  });

  it("finds the paragraph behind a question or a search result, in the language being read", async () => {
    const at = async (body: Json) => (await ok("POST", `/api/chapters/${chapter}/text/find`, body)).paragraph;
    const { paragraphs } = await ok("GET", `/api/chapters/${chapter}/text`);
    const jelly = paragraphs.findIndex((p: string) => p.includes("royal jelly"));
    expect(await at({ prompt: "Where does royal jelly come from?", answer: "Glands in a nurse bee's head" })).toBe(jelly);
    expect(await at({ passage: "Soon she becomes a nurse and feeds the young with royal jelly, a rich food made in" })).toBe(jelly);
    expect(await at({ passage: "Entirely unrelated volcanoes erupting underwater" })).toBeNull();
    await ok("POST", `/api/documents/${sample}/language`, { language: "hi" });
    expect(await at({ passage: "feeds the young with royal jelly" })).toBe(jelly);
    await ok("POST", `/api/documents/${sample}/language`, { language: "en" });
    expect((await call("POST", `/api/chapters/${chapter}/text/find`, { passage: "honey" }, "mallory")).status).toBe(404);
  });

  it("offers the ideas a reader misses as a quick round, and lets each be cleared", async () => {
    const id = `${chapter}-millionaire`;
    expect((await call("POST", "/api/revision")).status).toBe(409);
    const s = await ok("POST", `/api/games/${id}/start`, { restart: true });
    const { questions } = JSON.parse((await db().doc(`users/${uid}/gameSessions/${s.sessionId}`).get()).data()!.content) as Json;
    for (const q of questions.slice(0, 3)) await ok("POST", `/api/games/${id}/submit`, { sessionId: s.sessionId, move: { type: "answer", option: (q.answer + 1) % 4 } });
    await ok("POST", `/api/games/${id}/complete`, { sessionId: s.sessionId });
    const { count } = (await ok("GET", "/api/users/me/dashboard")).revision;
    expect(count).toBeGreaterThan(0);

    const before = (await ok("GET", "/api/users/me")).totalXP;
    const round = await ok("POST", "/api/revision");
    expect(round.questions).toHaveLength(5);
    expect(JSON.stringify(round)).not.toContain('"answer"');
    expect((await call("POST", `/api/revision/${round.id}`, { index: 1, option: 0 })).status).toBe(409);
    expect((await call("POST", `/api/revision/${round.id}`, { index: 0, option: 0 }, "mallory")).status).toBe(404);
    const answers = (await db().doc(`users/${uid}/revisions/${round.id}`).get()).data()!.questions.map((q: Json) => q.answer);
    let last: Json = {};
    for (const [index, option] of answers.entries()) last = await ok("POST", `/api/revision/${round.id}`, { index, option });
    expect(last).toMatchObject({ correct: true, finished: true, right: 5, total: 5, xpEarned: 25 });
    expect(await ok("POST", `/api/revision/${round.id}`, { index: 4, option: 0 })).toMatchObject({ right: 5 }); // Asking twice pays once.
    expect((await ok("GET", "/api/users/me")).totalXP).toBe(before + 25);
    expect((await ok("GET", "/api/users/me/dashboard")).revision.count).toBeLessThan(count);
  });

  it("finishes a chapter that already has enough wins from before the rule changed", async () => {
    const old = `${uid}c`;
    const { adventure } = await ok("GET", "/api/users/me/dashboard", undefined, old);
    await db().doc(`users/${old}/chapterProgress/${adventure.chapterId}`).update({ completedGameTypes: GAME_TYPES.slice(0, 7), chapterStatus: "in_progress" });
    const list = async () => (await ok("GET", `/api/documents/${adventure.documentId}/chapters`, undefined, old)).chapters.map((c: Json) => [c.status, c.completionPercentage, c.stars]);
    expect(await list()).toEqual([["completed", 100, 1], ["unlocked", 0, 0]]);
    expect(await list()).toEqual([["completed", 100, 1], ["unlocked", 0, 0]]);
    expect((await ok("GET", "/api/users/me", undefined, old)).stats.chaptersCompleted).toBe(1);
  });

  it("opens the first chapter while the rest of the book is still being made", async () => {
    // The second chapter fails, so the book as a whole can't be finished yet.
    const token = "ExponentPushToken[abcdefghijklmnopqrstuv]";
    expect((await call("POST", "/api/users/me/push", { token: "nope" })).status).toBe(400);
    await ok("POST", "/api/users/me/push", { token });
    await ok("POST", "/api/users/me/push", { token });
    expect((await db().doc(`users/${uid}`).get()).data()!.pushTokens).toEqual([token]);
    await ok("DELETE", "/api/users/me/push", { token });
    expect((await db().doc(`users/${uid}`).get()).data()!.pushTokens).toEqual([]);

    const { documentId, upload } = await ok("POST", "/api/documents/upload", { fileName: "Bees.txt", fileSize: bookText.length });
    await fetch(stack.base + upload.url, { method: upload.method, headers: { ...upload.headers, Authorization: `Bearer ${emulatorToken(uid)}` }, body: bookText });
    await ok("POST", "/api/documents/process", { documentId });
    const early = await until(`/api/documents/${documentId}/status`, (s) => s.currentChapterId);
    expect(early.currentChapterId).toBe(`${documentId}-c001`);
    expect((await call("GET", `/api/chapters/${documentId}-c001/text`)).status).toBe(200);
    const done = await until(`/api/documents/${documentId}/status`, (s) => s.processingStatus === "completed");
    expect(done.currentChapterId).toBe(`${documentId}-c001`);
    // It starts in its own language, whatever the app is in.
    expect((await ok("GET", `/api/chapters/${documentId}-c001`)).language.current).toBe("en");
  });

  it("waits for the next chapter when a reader is faster than the book", async () => {
    const { openChapter } = await import("@/lib/services/progress");
    const id = `${sample}-c001`;
    const progress = db().doc(`users/${uid}/chapterProgress/${id}`);
    expect(await openChapter(uid, sample, 2)).toBe(false); // Not earned.
    await progress.update({ chapterStatus: "completed" });
    expect(await openChapter(uid, sample, 2)).toBe(true);
    expect(await openChapter(uid, sample, 2)).toBe(false); // Already open.
    expect((await db().doc(`users/${uid}/documents/${sample}`).get()).data()!.currentChapterId).toBe(`${sample}-c002`);
  });

  it("does not bring the sample back once it is deleted, unless asked", async () => {
    await ok("DELETE", `/api/documents/${sample}`);
    expect((await ok("GET", "/api/documents")).documents.some((d: Json) => d.sample)).toBe(false);
    await ok("GET", "/api/users/me/dashboard");
    expect((await ok("GET", "/api/documents")).documents.some((d: Json) => d.sample)).toBe(false);
    await ok("POST", "/api/documents/sample");
    expect((await ok("GET", "/api/documents")).documents.some((d: Json) => d.sample)).toBe(true);
  });
});
