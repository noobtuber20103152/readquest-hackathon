import { createHash } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { llm } from "../ai/llm";
import { listening } from "../ai/sarvam-speech";
import { env } from "../env";
import { ApiError, notFound } from "../errors";
import { db } from "../firebase";
import { buildGame } from "../games/build";
import { engineFor } from "../games/engines";
import { normalize } from "../games/grounding";
import type { ChapterKnowledge } from "../games/knowledge";
import { readWord } from "../games/letters";
import { advance, newCycle, nextGame, type GameQueue } from "../games/queue";
import { ACHIEVEMENTS, gameXP, levelFor, nextStreak, XP, type Totals } from "../games/rewards";
import { GAME_TYPES, InvalidMove, type GameType } from "../games/types";
import { dayIn, spendDailyQuota, type Caller } from "../http";
import { chapterIdFor, chapterRef, documentIdOf, documentRef, gameIdFor, gameRef, parseGameId, progressRef, queueRef, sessionRef, translatedIdFor, user } from "../paths";
import { files, readJson } from "../storage";
import { z } from "zod";
import { searchChunks } from "../vectors";
import { availableGames, newProgress, percentDone, requireUnlocked, winsNeeded } from "./progress";
import { ensureTranslated, nameOf } from "./translations";

export const asQueue = (d: FirebaseFirestore.DocumentData): GameQueue => ({
  // Queues saved before a game was added don't list it yet.
  gameOrder: [...d.gameOrder, ...GAME_TYPES.filter((t) => !d.gameOrder.includes(t))], done: d.done, cycleNumber: d.cycleNumber, lastGameType: d.lastGameType,
});

/** The queue is created once and stored, so restarting the app never reshuffles it. */
export async function nextScheduledGame(uid: string, chapterId: string) {
  const { chapter } = await requireUnlocked(uid, chapterId);
  const available = availableGames(chapter);
  const queue = await db().runTransaction(async (tx) => {
    const snap = await tx.get(queueRef(uid, chapterId));
    if (snap.exists) return asQueue(snap.data()!);
    const created = newCycle(null);
    tx.set(queueRef(uid, chapterId), { ...created, documentId: documentIdOf(chapterId), chapterId, currentIndex: 0, updatedAt: Timestamp.now() });
    return created;
  });
  const type = nextGame(queue, available);
  return {
    next: type && { id: gameIdFor(chapterId, type), type },
    order: queue.gameOrder.map((t) => ({ id: gameIdFor(chapterId, t), type: t, done: queue.done.includes(t), available: available.includes(t) })),
    cycle: queue.cycleNumber,
  };
}

function present(id: string, s: FirebaseFirestore.DocumentData) {
  const engine = engineFor(s.gameType);
  const content = JSON.parse(s.content);
  const state = JSON.parse(s.state);
  return {
    sessionId: id, gameId: s.gameId, gameType: s.gameType as GameType, chapterId: s.chapterId, documentId: s.documentId, status: s.status as string,
    startedAt: s.startedAt, view: engine.view(content, state), finished: s.status !== "active",
  };
}

export async function startGame(uid: string, gameId: string, restart: boolean) {
  const { chapterId, documentId, gameType } = parseGameId(gameId);
  const { chapter } = await requireUnlocked(uid, chapterId);
  const language = (chapter.gameLanguage as string | null | undefined) ?? null;
  if (language && chapter.translations?.[language]?.status !== "ready") {
    await ensureTranslated(uid, chapterId);
    throw new ApiError(409, "games_not_ready", `This chapter's games aren't ready in ${nameOf(language)} yet. Open the chapter to see how far they are.`);
  }
  const sessions = user(uid).collection("gameSessions");
  const active = (await sessions.where("gameId", "==", gameId).where("status", "==", "active").limit(1).get()).docs[0];
  if (active && !restart && (active.data().language ?? null) === language) return present(active.id, active.data());
  if (active) await active.ref.update({ status: "abandoned" });

  const game = (await gameRef(uid, gameId).get()).data();
  if (!game) throw notFound("That game");
  if (!availableGames(chapter).includes(gameType)) throw new ApiError(409, "game_unavailable", "This chapter doesn't have enough material for this game yet.");
  // Each new session uses the next variant, so a replay is a fresh puzzle from the same chapter.
  const variant = (game.plays as number | undefined) ?? 0;
  let content: unknown;
  if (language) {
    const id = translatedIdFor(chapterId, language);
    const knowledge = await readJson<ChapterKnowledge>(files.knowledge(uid, documentId, id));
    content = buildGame(gameType, knowledge, id, variant, language) ?? buildGame(gameType, knowledge, id, 0, language);
  } else {
    content = variant === 0 ? JSON.parse(game.gameContent) : null;
    content ??= buildGame(gameType, await readJson<ChapterKnowledge>(files.knowledge(uid, documentId, chapterId)), chapterId, variant) ?? JSON.parse(game.gameContent);
  }
  const session = {
    documentId, chapterId, gameId, gameType, language, variant, content: JSON.stringify(content), state: JSON.stringify(engineFor(gameType).init(content)),
    status: "active", startedAt: Timestamp.now(), completedAt: null, score: 0, accuracy: 0, hintsUsed: 0, xpEarned: 0,
  };
  const ref = sessions.doc();
  await ref.set(session);
  await Promise.all([
    gameRef(uid, gameId).update({ plays: FieldValue.increment(1) }),
    user(uid).set({ stats: { gamesPlayed: FieldValue.increment(1) } }, { merge: true }),
    documentRef(uid, documentId).update({ lastOpenedAt: Timestamp.now() }),
  ]);
  return present(ref.id, session);
}

const spokenMove = z.object({ type: z.literal("say"), audio: z.base64().min(1), format: z.enum(["m4a", "webm", "wav"]) });
/** A recorded answer becomes the same move as a typed one. This happens before the transaction, because listening takes a moment. */
async function hear(uid: string, gameId: string, sessionId: string, rawMove: unknown) {
  const spoken = spokenMove.safeParse(rawMove);
  const engine = engineFor(parseGameId(gameId).gameType);
  if (!spoken.success || !engine.keyterms) return rawMove;
  const s = (await sessionRef(uid, sessionId).get()).data();
  if (!s || s.gameId !== gameId) throw notFound("That game session");
  if (s.status !== "active") throw new ApiError(409, "game_over", "This game has already finished.");
  await spendDailyQuota(uid, "spoken-answers", env().SPOKEN_ANSWERS_PER_DAY);
  try {
    const heard = await listening().transcribe(Buffer.from(spoken.data.audio, "base64"), spoken.data.format, engine.keyterms(JSON.parse(s.content)), s.language ?? undefined);
    return { type: "say", heard: heard.slice(0, 300) };
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(503, "listening_failed", "I couldn't listen just now. Tap or type your answer instead.");
  }
}

export async function submitMove(uid: string, gameId: string, sessionId: string, rawMove: unknown) {
  const { gameType } = parseGameId(gameId);
  const engine = engineFor(gameType);
  const move = engine.move.safeParse(await hear(uid, gameId, sessionId, rawMove));
  if (!move.success) throw new ApiError(400, "invalid_move", "That move isn't valid for this game.");
  const ref = sessionRef(uid, sessionId);
  const outcome = await db().runTransaction(async (tx) => {
    const s = (await tx.get(ref)).data();
    if (!s || s.gameId !== gameId) throw notFound("That game session");
    if (s.status !== "active") throw new ApiError(409, "game_over", "This game has already finished.");
    const content = JSON.parse(s.content);
    const before = JSON.parse(s.state);
    let applied;
    try {
      applied = engine.apply(content, before, move.data);
    } catch (e) {
      if (e instanceof InvalidMove) throw new ApiError(422, "invalid_move", e.message);
      throw e;
    }
    const updated = { state: JSON.stringify(applied.state), status: engine.result(content, applied.state) ? "finished" : "active" };
    tx.update(ref, updated);
    const session: FirebaseFirestore.DocumentData = { ...s, ...updated };
    return { session, feedback: applied.feedback, content, before };
  });
  const m = move.data as { type: string; name?: string };
  if (gameType === "millionaire" && m.name === "askAi") {
    const q = outcome.content.questions[outcome.before.answers.length];
    const note = await askAI(uid, outcome.session.chapterId, q, outcome.session.language);
    if (note) {
      const state = JSON.stringify({ ...JSON.parse(outcome.session.state), note });
      outcome.session.state = state;
      outcome.feedback.note = note;
      await ref.update({ state });
    }
  }
  return { ...present(sessionId, outcome.session), feedback: outcome.feedback };
}

/** A tutor's explanation from the chapter's own passages. Null falls back to the note written with the question. */
async function askAI(uid: string, chapterId: string, q: { question: string; options: string[]; answer: number }, language?: string | null): Promise<string | null> {
  try {
    await spendDailyQuota(uid, "ask-ai", 60);
    const passages = await searchChunks(uid, q.question, { chapterId, topK: 3 });
    if (!passages.length) return null;
    const text = (await llm().explain({ question: q.question, options: q.options, passages: passages.map((p) => p.text), ...(language && { language: nameOf(language) }) })).trim().slice(0, 700);
    return text && !normalize(text).includes(normalize(q.options[q.answer])) ? text : null;
  } catch {
    return null;
  }
}

/** Scores a finished game once. Repeating the call returns the saved result and awards nothing more. */
export async function completeGame({ uid, timezone }: Caller, gameId: string, sessionId: string) {
  const { chapterId, documentId, gameType } = parseGameId(gameId);
  const engine = engineFor(gameType);
  const today = dayIn(timezone);
  const u = user(uid);
  const outcome = await db().runTransaction(async (tx) => {
    const s = (await tx.get(sessionRef(uid, sessionId))).data();
    if (!s || s.gameId !== gameId) throw notFound("That game session");
    if (s.status === "completed") return JSON.parse(s.outcome);
    if (s.status !== "finished") throw new ApiError(409, "game_in_progress", "Finish the game first.");
    const [uSnap, pSnap, qSnap, cSnap, dSnap, questSnap] = await tx.getAll(
      u, progressRef(uid, chapterId), queueRef(uid, chapterId), chapterRef(uid, chapterId), documentRef(uid, documentId), u.collection("quests").doc(today),
    );
    const me = uSnap.data();
    const progress = pSnap.data();
    const chapter = cSnap.data();
    const doc = dSnap.data();
    if (!me || !progress || !chapter || !doc) throw notFound("That chapter");
    const nextId = chapterIdFor(documentId, chapter.chapterNumber + 1);
    const [nextSnap, nextChapter] = chapter.chapterNumber < doc.totalChapters ? await tx.getAll(progressRef(uid, nextId), chapterRef(uid, nextId)) : [];

    const now = Timestamp.now();
    const content = JSON.parse(s.content);
    const result = engine.result(content, JSON.parse(s.state))!;
    const available = availableGames(chapter);
    const done: GameType[] = progress.completedGameTypes;
    const firstWin = result.won && !done.includes(gameType);
    const awards = gameXP(result, !done.includes(gameType));
    const unlocked: { chapterId: string | null } = { chapterId: null };
    const stats = me.stats ?? {};
    const totals: Totals = {
      gamesWon: (stats.gamesWon ?? 0) + (result.won ? 1 : 0), chaptersCompleted: stats.chaptersCompleted ?? 0,
      perfectChapters: stats.perfectChapters ?? 0, booksCompleted: stats.booksCompleted ?? 0,
      won: { ...stats.won, [gameType]: (stats.won?.[gameType] ?? 0) + (result.won ? 1 : 0) },
    };

    let chapterCompleted = false;
    let bookCompleted = false;
    if (result.won) {
      const completed = firstWin ? [...done, gameType] : done;
      const perfect = result.perfect ? [...new Set([...progress.perfectGameTypes, gameType])] : progress.perfectGameTypes;
      chapterCompleted = progress.chapterStatus !== "completed" && completed.length >= winsNeeded(available.length);
      if (available.every((t) => perfect.includes(t)) && !progress.perfectChapter) totals.perfectChapters++;
      if (chapterCompleted) {
        awards.push({ label: "Chapter complete", xp: XP.chapter });
        totals.chaptersCompleted++;
        bookCompleted = (doc.completedChapters ?? 0) + 1 >= doc.totalChapters;
        if (bookCompleted) {
          awards.push({ label: "Book complete", xp: XP.book });
          totals.booksCompleted++;
        }
        // A chapter that is still being made opens as soon as it's ready.
        if (nextSnap && !nextSnap.exists && nextChapter.data()?.processingStatus === "ready") {
          unlocked.chapterId = nextId;
          tx.set(progressRef(uid, nextId), newProgress(documentId, nextId));
        }
      }
      tx.update(progressRef(uid, chapterId), {
        completedGameTypes: completed, perfectGameTypes: perfect, totalGamesCompleted: completed.length,
        perfectChapter: available.every((t) => perfect.includes(t)),
        chapterStatus: chapterCompleted || progress.chapterStatus === "completed" ? "completed" : "in_progress",
        completionPercentage: percentDone(completed.length, available.length), updatedAt: now,
      });
      const queue = advance(qSnap.exists ? asQueue(qSnap.data()!) : newCycle(null), gameType, available);
      tx.set(queueRef(uid, chapterId), { ...queue, documentId, chapterId, currentIndex: queue.done.length, updatedAt: now });
      if (questSnap.exists) {
        const tasks = questSnap.data()!.tasks as { gameId: string; done: boolean }[];
        if (tasks.some((t) => t.gameId === gameId && !t.done)) tx.update(questSnap.ref, { tasks: tasks.map((t) => (t.gameId === gameId ? { ...t, done: true } : t)) });
      }
    } else if (progress.chapterStatus === "unlocked") {
      tx.update(progressRef(uid, chapterId), { chapterStatus: "in_progress", updatedAt: now });
    }

    const xpEarned = awards.reduce((sum, a) => sum + a.xp, 0);
    const totalXP = me.totalXP + xpEarned;
    const level = levelFor(totalXP);
    const held: string[] = me.achievementIds ?? [];
    const earned = ACHIEVEMENTS.filter((a) => !held.includes(a.id) && a.earned(totals));
    for (const a of earned) tx.set(u.collection("achievements").doc(a.id), { achievementType: a.id, title: a.title, description: a.description, unlockedAt: now });
    tx.set(u, {
      totalXP, currentLevel: level, readingStreak: nextStreak(me.readingStreak, me.lastActiveDay, today), lastActiveDay: today,
      longestStreak: Math.max(me.longestStreak ?? 0, nextStreak(me.readingStreak, me.lastActiveDay, today)),
      achievementIds: [...held, ...earned.map((a) => a.id)],
      stats: {
        gamesCompleted: FieldValue.increment(1), gamesWon: totals.gamesWon, won: totals.won, chaptersCompleted: totals.chaptersCompleted,
        perfectChapters: totals.perfectChapters, booksCompleted: totals.booksCompleted,
        correct: FieldValue.increment(result.correct), incorrect: FieldValue.increment(result.incorrect), hintsUsed: FieldValue.increment(result.hintsUsed),
      },
      updatedAt: now,
    }, { merge: true });
    tx.set(u.collection("daily").doc(today), {
      day: today, games: FieldValue.increment(1), won: FieldValue.increment(result.won ? 1 : 0), xp: FieldValue.increment(xpEarned),
      correct: FieldValue.increment(result.correct), incorrect: FieldValue.increment(result.incorrect),
    }, { merge: true });
    tx.set(documentRef(uid, documentId), {
      lastOpenedAt: now, currentChapterId: unlocked.chapterId ?? (doc.currentChapterId || chapterId),
      ...(chapterCompleted && { completedChapters: FieldValue.increment(1) }), ...(bookCompleted && { completedAt: now }),
    }, { merge: true });

    // Per-concept accuracy drives "needs revision".
    const byConcept = new Map<string, { name: string; right: number; wrong: number }>();
    result.reviews.forEach((r, i) => {
      const name: string = gameType === "millionaire" ? content.questions[i].concept : ["wordle", "hangman"].includes(gameType) ? readWord(content.word, content.alphabet) : gameType === "crossword" ? readWord(content.entries[i].word, content.alphabet)
        : gameType === "rap" ? content.bars[i].word : gameType === "antakshari" && content.rounds[i].kind !== "next" ? content.rounds[i].answer : "";
      if (!name) return;
      const entry = byConcept.get(normalize(name)) ?? { name, right: 0, wrong: 0 };
      entry[r.correct ? "right" : "wrong"]++;
      byConcept.set(normalize(name), entry);
    });
    for (const [key, c] of byConcept) {
      const id = createHash("sha256").update(`${chapterId}:${key}`).digest("hex").slice(0, 24);
      tx.set(u.collection("concepts").doc(id), {
        name: c.name, documentId, chapterId, chapterTitle: chapter.title, right: FieldValue.increment(c.right), wrong: FieldValue.increment(c.wrong), lastSeen: now,
      }, { merge: true });
    }

    const seconds = Math.round((now.toMillis() - s.startedAt.toMillis()) / 1000);
    const attempted = result.correct + result.incorrect;
    const accuracy = attempted ? Math.round((result.correct / attempted) * 100) : 0;
    const outcome = {
      sessionId, gameId, gameType, chapterId, documentId, ...result, score: Math.round(result.score * 100), accuracy, seconds,
      reviews: result.reviews.map((r) => ({ ...r, page: chapter.startPage ? r.page : undefined })),
      awards, xpEarned, totalXP, level, leveledUp: level > me.currentLevel, replay: done.includes(gameType),
      achievements: earned.map(({ id, title, description }) => ({ id, title, description })),
      chapterCompleted, bookCompleted, unlockedChapterId: unlocked.chapterId,
      wins: result.won && firstWin ? done.length + 1 : done.length, winsNeeded: winsNeeded(available.length), chapterTitle: chapter.title, documentTitle: doc.title,
    };
    tx.update(sessionRef(uid, sessionId), {
      status: "completed", completedAt: now, score: outcome.score, accuracy, hintsUsed: result.hintsUsed, xpEarned, seconds, won: result.won, outcome: JSON.stringify(outcome),
    });
    return outcome;
  });
  // Start on the next chapter's games now, so a reader in another language waits less.
  if (outcome.unlockedChapterId) await ensureTranslated(uid, outcome.unlockedChapterId).catch(() => {});
  return outcome;
}
