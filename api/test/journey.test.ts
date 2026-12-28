import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/firebase";
import { GAME_TYPES, type GameType } from "@/lib/games/types";
import { files, readJson, saveJson } from "@/lib/storage";
import { bookText } from "./support/book";
import { emulatorToken, startStack } from "./support/stack";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let stack: Awaited<ReturnType<typeof startStack>>;
const uid = `asha${Date.now()}`;

async function call(method: string, path: string, body?: unknown, who = uid): Promise<{ status: number; json: Json }> {
  const res = await fetch(stack.base + path, {
    method, headers: { Authorization: `Bearer ${emulatorToken(who)}`, "Content-Type": "application/json", "x-timezone": "Asia/Kolkata" }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const ok = async (...args: Parameters<typeof call>) => {
  const r = await call(...args);
  if (r.status !== 200) throw new Error(`${args[0]} ${args[1]} → ${r.status} ${JSON.stringify(r.json)}`);
  return r.json;
};
async function until(path: string, done: (j: Json) => boolean) {
  for (let i = 0; i < 200; i++) {
    const j = await ok("GET", path);
    if (done(j)) return j;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting on ${path}`);
}
async function upload(name = "The Bee Year.txt", text = bookText) {
  const { documentId, upload: u } = await ok("POST", "/api/documents/upload", { fileName: name, fileSize: text.length });
  expect((await fetch(u.needsAuth ? stack.base + u.url : u.url, { method: u.method, headers: { ...u.headers, ...(u.needsAuth && { Authorization: `Bearer ${emulatorToken(uid)}` }) }, body: text })).status).toBe(200);
  return documentId as string;
}

/** Winning moves, worked out from the stored answers that the app itself never receives. */
async function winningMoves(sessionId: string, type: GameType): Promise<Json[]> {
  const s = (await db().doc(`users/${uid}/gameSessions/${sessionId}`).get()).data()!;
  const c = JSON.parse(s.content) as Json;
  switch (type) {
    case "millionaire": return c.questions.map((q: Json) => ({ type: "answer", option: q.answer }));
    case "wordle": return [{ type: "guess", word: c.word }];
    case "hangman": return [...new Set(c.word as string)].map((letter) => ({ type: "letter", letter }));
    case "crossword": {
      const cells: Json = {};
      for (const e of c.entries) [...e.word].forEach((l: string, i: number) => (cells[`${e.row + (e.dir === "down" ? i : 0)},${e.col + (e.dir === "across" ? i : 0)}`] = l));
      return [{ type: "fill", cells }];
    }
    case "memory": return c.pairs.map((_: unknown, p: number) => { const [a, b] = c.cards.flatMap((x: Json, i: number) => (x.pair === p ? [i] : [])); return { type: "flip", a, b }; });
    case "order": return [{ type: "submit", order: c.items.map((_: unknown, i: number) => c.shown.indexOf(i)) }];
    case "connections": return c.groups.map((g: Json) => ({ type: "group", words: g.words }));
    case "wordsearch": return c.words.map((w: Json) => ({ type: "select", from: w.from, to: w.to }));
    case "rap": return c.bars.map((b: Json) => ({ type: "pick", option: b.answer }));
    case "antakshari": return c.rounds.map((r: Json) => ({ type: "say", heard: r.answer }));
    case "spotlie": return c.lines.flatMap((l: Json, line: number) => (l.lie ? [{ type: "buzz", line }] : []));
  }
}
async function win(gameId: string, type: GameType) {
  const s = await ok("POST", `/api/games/${gameId}/start`, { restart: true });
  let last: Json = s;
  for (const move of await winningMoves(s.sessionId, type)) last = await ok("POST", `/api/games/${gameId}/submit`, { sessionId: s.sessionId, move });
  expect(last.finished).toBe(true);
  return { sessionId: s.sessionId as string, result: await ok("POST", `/api/games/${gameId}/complete`, { sessionId: s.sessionId }) };
}

beforeAll(async () => {
  stack = await startStack();
});
afterAll(async () => {
  await stack?.stop();
});

/** XP each game pays on top of the usual 45 when it is played perfectly. */
const BONUS: Partial<Record<GameType, number>> = { millionaire: 230, rap: 20, antakshari: 3 * (1 + 2 + 3 + 4 * 5), spotlie: 30 };

describe("a reader's journey", () => {
  let doc: string;
  let first: string;

  it("shows the website and a download address", async () => {
    const page = await fetch(`${stack.base}/`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("Read a chapter. Then play it.");
    expect((await fetch(`${stack.base}/download`, { redirect: "manual" })).status).toBe(307);
  });

  it("requires a valid token", async () => {
    expect((await fetch(`${stack.base}/api/users/me/dashboard`)).status).toBe(401);
    const expired = await fetch(`${stack.base}/api/users/me`, { headers: { Authorization: `Bearer ${emulatorToken(uid, -7200)}` } });
    expect(expired.status).toBe(401);
    expect((await fetch(`${stack.base}/api/jobs/run`, { method: "POST" })).status).toBe(401);
  });

  it("relays uploads for browsers instead of sending them to the bucket", async () => {
    const res = await fetch(`${stack.base}/api/documents/upload`, {
      method: "POST", headers: { Authorization: `Bearer ${emulatorToken("web-reader")}`, "Content-Type": "application/json", Origin: "http://localhost:8081" }, body: JSON.stringify({ fileName: "a.txt", fileSize: 10 }),
    });
    expect((await res.json()).upload).toMatchObject({ needsAuth: true });
    expect(res.headers.get("access-control-allow-origin")).toBe("http://localhost:8081");
  });

  it("rejects unsupported and oversized files", async () => {
    expect((await call("POST", "/api/documents/upload", { fileName: "a.exe", fileSize: 10 })).status).toBe(415);
    expect((await call("POST", "/api/documents/upload", { fileName: "a.pdf", fileSize: 99_000_000 })).status).toBe(413);
  });

  it("fails clearly, then continues from the saved step on retry", async () => {
    doc = await upload();
    stack.services.failNext.add("questions");
    await ok("POST", "/api/documents/process", { documentId: doc });
    await ok("POST", "/api/documents/process", { documentId: doc }); // Asking twice must not start two jobs.
    const failed = await until(`/api/documents/${doc}/status`, (s) => ["completed", "failed"].includes(s.processingStatus));
    expect(failed).toMatchObject({ processingStatus: "failed", processingError: { retryable: true } });
    await ok("POST", "/api/documents/process", { documentId: doc });
    await until(`/api/documents/${doc}/status`, (s) => s.processingStatus === "completed");
    // Each chapter was finished exactly once, so the retry kept the one that had succeeded.
    expect(stack.services.calls.filter((c) => c === "issues")).toHaveLength(2);
  });

  it("creates grounded chapters and stable vectors", async () => {
    const { chapters } = await ok("GET", `/api/documents/${doc}/chapters`);
    expect(chapters.map((c: Json) => [c.title, c.status])).toEqual([["Inside the Hive", "unlocked"], ["The Waggle Dance", "locked"]]);
    first = chapters[0].id;
    const detail = await ok("GET", `/api/chapters/${first}`);
    expect(detail.summary).toContain("queen");
    expect(detail.games.every((g: Json) => g.status === "ready")).toBe(true);
    const stored = JSON.stringify((await db().collection(`users/${uid}/documents/${doc}/chapters/${first}/games`).get()).docs.map((d) => d.data()));
    expect(stored).not.toMatch(/light bulb|ROBOT/);
    expect([...stack.services.vectors.values()].every((v) => v.metadata.userId === uid && v.metadata.documentId === doc)).toBe(true);
    expect((await ok("GET", "/api/search?q=royal%20jelly")).results[0].chapterId).toBe(first);
  });

  it("keeps locked chapters and other readers out", async () => {
    const second = first.replace("c001", "c002");
    expect((await call("GET", `/api/chapters/${second}/text`)).status).toBe(403);
    expect((await call("POST", `/api/games/${second}-wordle/start`, {})).status).toBe(403);
    expect((await call("POST", `/api/chapters/${second}/audiobook`)).status).toBe(403);
    for (const path of [`/api/documents/${doc}`, `/api/chapters/${first}`, `/api/chapters/${first}/text`, `/api/documents/${doc}/chapters`]) expect((await call("GET", path, undefined, "mallory")).status).toBe(404);
    expect((await call("POST", `/api/games/${first}-wordle/start`, {}, "mallory")).status).toBe(404);
    expect((await call("DELETE", `/api/documents/${doc}`, undefined, "mallory")).status).toBe(404);
    expect((await ok("GET", "/api/search?q=royal%20jelly", undefined, "mallory")).results).toEqual([]);
  });

  it("never sends answers to the app while a game is running", async () => {
    for (const type of ["wordle", "hangman", "crossword", "millionaire", "order"] as const) {
      const s = await ok("POST", `/api/games/${first}-${type}/start`, {});
      const content = JSON.parse((await db().doc(`users/${uid}/gameSessions/${s.sessionId}`).get()).data()!.content);
      const sent = JSON.stringify(s);
      if (content.word) expect(sent).not.toContain(content.word);
      if (content.entries) for (const e of content.entries) expect(sent).not.toContain(`"${e.word}"`);
      expect(sent).not.toMatch(/"answer":\s*[\d"]|"explanation":"|"items"/);
    }
  });

  it("hides the audio games' answers and lies", async () => {
    for (const type of ["rap", "antakshari", "spotlie"] as const) {
      const s = await ok("POST", `/api/games/${first}-${type}/start`, {});
      const c = JSON.parse((await db().doc(`users/${uid}/gameSessions/${s.sessionId}`).get()).data()!.content) as Json;
      const sent = JSON.stringify(s);
      expect(sent).not.toMatch(/"answer"|"lie":|"truth":"/);
      if (type === "antakshari") for (const r of c.rounds) expect(sent).not.toContain(`"${r.answer}"`);
      if (type === "spotlie") for (const l of c.lines) if (l.truth) expect(sent).not.toContain(l.truth);
    }
  });

  it("speaks each line once, and keeps it private", async () => {
    const id = `${first}-spotlie`;
    const s = await ok("POST", `/api/games/${id}/start`, {});
    const line = `/api/games/${id}/lines/1?session=${s.sessionId}`;
    const spoken = () => stack.services.calls.filter((c) => c === "tts").length;
    const before = spoken();
    const { url, needsAuth } = await ok("GET", line);
    await ok("GET", line);
    expect(spoken()).toBe(before + 1);
    const audio = await fetch(needsAuth ? stack.base + url : url, { headers: { ...(needsAuth && { Authorization: `Bearer ${emulatorToken(uid)}` }), Range: "bytes=0-99" } });
    expect([audio.status, (await audio.arrayBuffer()).byteLength]).toEqual([206, 100]);
    expect((await call("GET", line, undefined, "mallory")).status).toBe(404);
    expect((await call("GET", `/api/games/${id}/lines/99?session=${s.sessionId}`)).status).toBe(404);
    const r = await ok("POST", `/api/games/${first}-rap/start`, {});
    expect((await call("GET", `/api/games/${first}-rap/lines/full?session=${r.sessionId}`)).status).toBe(404);
  });

  it("listens to a spoken answer", async () => {
    const id = `${first}-antakshari`;
    const s = await ok("POST", `/api/games/${id}/start`, { restart: true });
    const c = JSON.parse((await db().doc(`users/${uid}/gameSessions/${s.sessionId}`).get()).data()!.content) as Json;
    const move = { type: "say", audio: Buffer.from("a recording").toString("base64"), format: "m4a" };
    const say = () => call("POST", `/api/games/${id}/submit`, { sessionId: s.sessionId, move });
    stack.services.heard = `umm, ${c.rounds[0].answer}!`;
    expect((await say()).json.feedback).toMatchObject({ correct: true, streak: 1, heard: stack.services.heard });
    stack.services.heard = "";
    expect((await say()).json.feedback).toMatchObject({ retry: true });
    stack.services.failNext.add("stt");
    expect(await say()).toMatchObject({ status: 503, json: { error: { code: "listening_failed" } } });
    expect((await call("POST", `/api/games/${id}/submit`, { sessionId: s.sessionId, move: { ...move, audio: "not base64!" } })).status).toBe(400);
  });

  it("adds the audio games to a chapter made before they existed, and leaves its other games alone", async () => {
    const ref = db().doc(`users/${uid}/documents/${doc}/chapters/${first}`);
    const { games } = (await ref.get()).data()!;
    const old = Object.fromEntries(Object.entries(games).filter(([t]) => !["rap", "antakshari", "spotlie"].includes(t)));
    await ref.update({ games: old });
    await db().doc(`users/${uid}/gameQueues/${first}`).set({ gameOrder: Object.keys(old), done: [], cycleNumber: 1, lastGameType: null, documentId: doc, chapterId: first });
    const file = files.knowledge(uid, doc, first);
    const knowledge = await readJson<Json>(file);
    for (const k of ["raps", "riddles", "stories"]) delete knowledge[k];
    await saveJson(file, knowledge);
    const crossword = async () => (await ref.collection("games").doc(`${first}-crossword`).get()).data();
    const before = await crossword();
    expect((await ok("GET", `/api/chapters/${first}`)).games.filter((g: Json) => g.status === "pending")).toHaveLength(3);
    await ok("POST", `/api/chapters/${first}/games/generate`);
    const after = await until(`/api/chapters/${first}`, (c) => !c.regenerating);
    expect(after.games.every((g: Json) => g.status === "ready")).toBe(true);
    expect(await crossword()).toEqual(before);
    expect((await ok("GET", `/api/chapters/${first}/games/next`)).order).toHaveLength(GAME_TYPES.length);
  });

  it("resumes a game where it was left", async () => {
    const id = `${first}-wordle`;
    const s = await ok("POST", `/api/games/${id}/start`, {});
    await ok("POST", `/api/games/${id}/submit`, { sessionId: s.sessionId, move: { type: "guess", word: "ZZZZZ" } });
    const again = await ok("POST", `/api/games/${id}/start`, {});
    expect(again.sessionId).toBe(s.sessionId);
    expect(again.view.guesses).toHaveLength(1);
    expect((await call("POST", `/api/games/${id}/submit`, { sessionId: s.sessionId, move: { type: "guess", word: "no" } })).status).toBe(400);
    expect((await call("POST", `/api/games/${id}/complete`, { sessionId: s.sessionId })).status).toBe(409);
  });

  it("answers Ask AI from the chapter", async () => {
    const id = `${first}-millionaire`;
    const s = await ok("POST", `/api/games/${id}/start`, { restart: true });
    const r = await ok("POST", `/api/games/${id}/submit`, { sessionId: s.sessionId, move: { type: "lifeline", name: "askAi" } });
    expect(r.view.note).toContain("divide the work");
    expect((await call("POST", `/api/games/${id}/submit`, { sessionId: s.sessionId, move: { type: "lifeline", name: "askAi" } })).status).toBe(422);
  });

  it("awards XP once, unlocks the next chapter and finishes the book", async () => {
    const order = await ok("GET", `/api/chapters/${first}/games/next`);
    expect(await ok("GET", `/api/chapters/${first}/games/next`)).toEqual(order);
    expect(new Set(order.order.map((g: Json) => g.type))).toEqual(new Set(GAME_TYPES));

    // Losing earns nothing and leaves the game to be won later.
    const lost = await ok("POST", `/api/games/${first}-hangman/start`, { restart: true });
    await ok("POST", `/api/games/${first}-hangman/submit`, { sessionId: lost.sessionId, move: { type: "giveUp" } });
    expect(await ok("POST", `/api/games/${first}-hangman/complete`, { sessionId: lost.sessionId })).toMatchObject({ won: false, xpEarned: 0 });

    for (const chapter of [first, first.replace("c001", "c002")]) {
      let final: Json = {};
      for (let i = 0; i < GAME_TYPES.length; i++) {
        const { next } = await ok("GET", `/api/chapters/${chapter}/games/next`);
        const { sessionId, result } = await win(next.id, next.type);
        expect(result).toMatchObject({ won: true, replay: false });
        expect(result.xpEarned).toBe(45 + (BONUS[next.type as GameType] ?? 0) + (i === 4 ? 100 + (chapter === first ? 0 : 250) : 0));
        expect(await ok("POST", `/api/games/${next.id}/complete`, { sessionId })).toEqual(result); // Duplicate request.
        if (result.chapterCompleted) final = result;
        expect(result.chapterCompleted).toBe(i === 4); // Five wins finish a chapter. The rest are for stars.
      }
      expect(final.chapterCompleted).toBe(true);
      expect(final.unlockedChapterId).toBe(chapter === first ? first.replace("c001", "c002") : null);
    }
    const me = await ok("GET", "/api/users/me");
    expect(me.totalXP).toBe(2 * (GAME_TYPES.length * 45 + Object.values(BONUS).reduce((a, b) => a + b) + 100) + 250);
    expect(me.stats).toMatchObject({ chaptersCompleted: 2, booksCompleted: 1, booksUploaded: 1, gamesWon: 2 * GAME_TYPES.length });

    const replay = await win(`${first}-memory`, "memory");
    expect(replay.result).toMatchObject({ replay: true, xpEarned: 0 });
    expect((await ok("GET", "/api/users/me")).totalXP).toBe(me.totalXP);
  });

  it("builds a different puzzle for a replay", async () => {
    const contents = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const s = await ok("POST", `/api/games/${first}-crossword/start`, { restart: true });
      contents.add((await db().doc(`users/${uid}/gameSessions/${s.sessionId}`).get()).data()!.content);
    }
    expect(contents.size).toBe(3);
  });

  it("generates an audiobook once, resumes after a failure and remembers the position", async () => {
    stack.services.failNext.add("tts");
    await ok("POST", `/api/chapters/${first}/audiobook`);
    await until(`/api/audiobooks/${first}/status`, (a) => a.generationStatus === "failed");
    await ok("POST", `/api/chapters/${first}/audiobook`);
    const book = await until(`/api/audiobooks/${first}/status`, (a) => a.generationStatus === "completed");
    expect(book.duration).toBeGreaterThan(60);
    const spoken = stack.services.calls.filter((c) => c === "tts").length;
    await ok("POST", `/api/chapters/${first}/audiobook`);
    expect(stack.services.calls.filter((c) => c === "tts").length).toBe(spoken);
    const [{ url, needsAuth }] = book.segments;
    const part = await fetch(needsAuth ? stack.base + url : url, { headers: { ...(needsAuth && { Authorization: `Bearer ${emulatorToken(uid)}` }), Range: "bytes=0-99" } });
    expect([part.status, (await part.arrayBuffer()).byteLength]).toEqual([206, 100]);
    expect((await fetch(`${stack.base}/api/audiobooks/${first}/segments/0`, { headers: { Authorization: `Bearer ${emulatorToken("mallory")}` } })).status).toBe(404);
    await ok("PUT", `/api/audiobooks/${first}/position`, { position: 42 });
    expect((await ok("GET", `/api/audiobooks/${first}/status`)).position).toBe(42);
  });

  it("records the same chapter in another language, translating it only once", async () => {
    const options = await ok("GET", `/api/chapters/${first}/audiobook`);
    expect(options).toMatchObject({ original: "en", last: "en" });
    expect(options.languages).toHaveLength(11);
    expect(options.languages[0]).toMatchObject({ code: "en", status: "completed" });
    const count = (name: string) => stack.services.calls.filter((c) => c === name).length;

    // The voice fails after the translation is done, so trying again must reuse the translation.
    stack.services.failNext.add("tts");
    const { id } = await ok("POST", `/api/chapters/${first}/audiobook`, { language: "or" });
    expect(id).toBe(`${first}-or`);
    await until(`/api/audiobooks/${id}/status`, (a) => a.generationStatus === "failed");
    const translated = count("translate");
    expect(translated).toBeGreaterThan(0);
    stack.services.voiced.length = 0;
    await ok("POST", `/api/chapters/${first}/audiobook`, { language: "or" });
    const book = await until(`/api/audiobooks/${id}/status`, (a) => a.generationStatus === "completed");
    expect(book).toMatchObject({ language: "or", chapterId: first, position: 0, progress: 100 });
    expect(count("translate")).toBe(translated);
    expect(new Set(stack.services.voiced)).toEqual(new Set(["od-IN"]));
    const [{ url, needsAuth }] = book.segments;
    expect((await fetch(needsAuth ? stack.base + url : url, { headers: { ...(needsAuth && { Authorization: `Bearer ${emulatorToken(uid)}` }) } })).status).toBe(200);

    // Each language keeps its own place, and the book's own language is never translated.
    await ok("PUT", `/api/audiobooks/${id}/position`, { position: 7 });
    expect((await ok("GET", `/api/audiobooks/${first}/status`)).position).toBe(42);
    expect(await ok("GET", `/api/chapters/${first}/audiobook`)).toMatchObject({ last: "or" });
    expect((await ok("POST", `/api/chapters/${first}/audiobook`, { language: "en" })).id).toBe(first);
    expect(count("translate")).toBe(translated);
    expect((await call("POST", `/api/chapters/${first}/audiobook`, { language: "fr" })).status).toBe(400);
    expect((await call("GET", `/api/chapters/${first}/audiobook`, undefined, "mallory")).status).toBe(404);
    expect((await call("GET", `/api/audiobooks/${id}/status`, undefined, "mallory")).status).toBe(404);
  });

  it("reports the dashboard, quest and analytics", async () => {
    await ok("POST", `/api/chapters/${first}/activity`, { kind: "read", seconds: 120 });
    const d = await ok("GET", "/api/users/me/dashboard");
    expect(d.profile).toMatchObject({ streak: 1 });
    expect(d.profile.stats.readingSeconds).toBe(120);
    expect(d.recentAchievements).toHaveLength(3);
    expect(d.dailyQuest.tasks.length).toBeGreaterThan(0);
    const a = await ok("GET", "/api/users/me/analytics");
    expect(a.days).toHaveLength(28);
    expect(a.days.at(-1).games).toBe(2 * GAME_TYPES.length + 2);
    expect(a.achievements.filter((x: Json) => x.unlockedAt).map((x: Json) => x.id).sort()).toEqual(["book-explorer", "first-adventure", "knowledge-master", "perfect-reader"]);
  });

  it("deletes a document and everything made from it", async () => {
    await ok("DELETE", `/api/documents/${doc}`);
    expect((await call("GET", `/api/documents/${doc}`)).status).toBe(404);
    expect([...stack.services.vectors.values()].filter((v) => v.metadata.documentId === doc)).toEqual([]);
    expect((await db().collection(`users/${uid}/chapterProgress`).where("documentId", "==", doc).get()).size).toBe(0);
    expect((await ok("GET", "/api/users/me/dashboard")).continueReading.map((d: Json) => d.sample)).toEqual([true]); // Only the sample book is left.
  });

  it("limits uploads per day", async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await call("POST", "/api/documents/upload", { fileName: "a.txt", fileSize: 10 })).status);
    expect(statuses.at(-1)).toBe(429);
  });
});
