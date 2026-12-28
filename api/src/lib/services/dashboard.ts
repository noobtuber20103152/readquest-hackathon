import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { nextGame } from "../games/queue";
import { ACHIEVEMENTS, levelStart, nextStreak } from "../games/rewards";
import type { GameType } from "../games/types";
import { dayIn, type Caller } from "../http";
import { chapterRef, documentIdOf, documents, gameIdFor, progressRef, queueRef, user } from "../paths";
import { view } from "./library";
import { asQueue, nextScheduledGame } from "./play";
import { availableGames, requireUnlocked, winsNeeded } from "./progress";
import { ideasToRevise } from "./revision";
import { giveSampleBook } from "./sample";

type Data = FirebaseFirestore.DocumentData;
const daysAgo = (today: string, n: number) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

export async function profile(caller: Caller) {
  const me = (await user(caller.uid).get()).data()!;
  const today = dayIn(caller.timezone);
  const s = me.stats ?? {};
  return {
    uid: caller.uid, displayName: me.displayName, email: me.email, photoURL: me.photoURL, language: (me.language ?? null) as string | null, totalXP: me.totalXP, level: me.currentLevel,
    levelStart: levelStart(me.currentLevel), nextLevelAt: levelStart(me.currentLevel + 1),
    // A streak still counts today until the day is over.
    streak: me.lastActiveDay && me.lastActiveDay >= daysAgo(today, 1) ? me.readingStreak : 0, activeToday: me.lastActiveDay === today, longestStreak: me.longestStreak ?? 0,
    stats: {
      booksUploaded: s.booksUploaded ?? 0, chaptersCompleted: s.chaptersCompleted ?? 0, booksCompleted: s.booksCompleted ?? 0, gamesPlayed: s.gamesPlayed ?? 0,
      gamesWon: s.gamesWon ?? 0, readingSeconds: s.readingSeconds ?? 0, listeningSeconds: s.listeningSeconds ?? 0,
      accuracy: s.correct + s.incorrect ? Math.round((s.correct / (s.correct + s.incorrect)) * 100) : null,
    },
  };
}

async function achievements(uid: string) {
  const held = new Map((await user(uid).collection("achievements").get()).docs.map((d) => [d.id, d.data().unlockedAt as Timestamp]));
  return ACHIEVEMENTS.map(({ id, title, description }) => ({ id, title, description, unlockedAt: held.get(id) ?? null }));
}

export async function dashboard(caller: Caller) {
  const { uid } = caller;
  await giveSampleBook(uid);
  const [me, recent, badges, ideas] = await Promise.all([profile(caller), documents(uid).orderBy("lastOpenedAt", "desc").limit(8).get(), achievements(uid), ideasToRevise(uid)]);
  const library = recent.docs.map((d) => view(d.id, d.data())).filter((d) => d.processingStatus !== "awaiting_upload");
  // A book can be opened as soon as its first chapter is ready.
  const current = library.find((d) => d.currentChapterId && d.completionPercentage < 100) ?? library.find((d) => d.currentChapterId);
  let adventure = null;
  if (current?.currentChapterId) {
    const [c, p] = (await Promise.all([chapterRef(uid, current.currentChapterId).get(), progressRef(uid, current.currentChapterId).get()])).map((d) => d.data());
    if (c && p) {
      adventure = {
        documentId: current.id, documentTitle: current.title, chapterId: current.currentChapterId, chapterTitle: c.title, chapterNumber: c.chapterNumber, next: (await nextScheduledGame(uid, current.currentChapterId)).next,
        wins: p.completedGameTypes.length as number, gamesNeeded: winsNeeded(availableGames(c).length), finished: p.chapterStatus === "completed", started: !!p.readAt || p.completedGameTypes.length > 0, sample: current.sample,
      };
    }
  }
  return {
    profile: me, continueReading: library.slice(0, 5), adventure, dailyQuest: await dailyQuest(caller),
    revision: { count: ideas.length, ideas: ideas.slice(0, 3).map((i) => i.name) },
    recentAchievements: badges.filter((a) => a.unlockedAt).sort((a, b) => b.unlockedAt!.toMillis() - a.unlockedAt!.toMillis()).slice(0, 3),
  };
}

interface QuestTask {
  gameId: string;
  gameType: GameType;
  chapterId: string;
  chapterTitle: string;
  documentTitle: string;
  done: boolean;
  reason: "next" | "revision";
}
/** Three games chosen once a day: two next in line, and one from a chapter whose concepts need revision when there is one. */
export async function dailyQuest(caller: Caller) {
  const { uid } = caller;
  const today = dayIn(caller.timezone);
  const ref = user(uid).collection("quests").doc(today);
  const saved = (await ref.get()).data()?.tasks as QuestTask[] | undefined;
  if (saved?.length) {
    const exists = await Promise.all(saved.map((t) => chapterRef(uid, t.chapterId).get()));
    const kept = saved.filter((_, i) => exists[i].exists);
    if (kept.length) return { day: today, tasks: kept };
  }
  const tasks: QuestTask[] = [];
  const add = (chapterId: string, chapterTitle: string, documentTitle: string, gameType: GameType, reason: QuestTask["reason"]) => {
    const gameId = gameIdFor(chapterId, gameType);
    if (tasks.length < 3 && !tasks.some((t) => t.gameId === gameId)) tasks.push({ gameId, gameType, chapterId, chapterTitle, documentTitle, done: false, reason });
  };
  const weak = (await weakConcepts(uid))[0];
  if (weak) {
    const { chapter } = await requireUnlocked(uid, weak.chapterId);
    if (availableGames(chapter).includes("millionaire")) add(weak.chapterId, chapter.title, "", "millionaire", "revision");
  }
  for (const d of (await documents(uid).orderBy("lastOpenedAt", "desc").limit(6).get()).docs) {
    const doc = d.data();
    if (!doc.currentChapterId || tasks.length >= 3) continue;
    await nextScheduledGame(uid, doc.currentChapterId);
    const [chapter, queue] = await Promise.all([chapterRef(uid, doc.currentChapterId).get(), queueRef(uid, doc.currentChapterId).get()]);
    const q = asQueue(queue.data()!);
    const available = availableGames(chapter.data()!);
    const done: GameType[] = [...q.done];
    for (let i = 0; i < 3; i++) {
      const type = nextGame({ ...q, done }, available);
      if (!type) break;
      done.push(type);
      add(doc.currentChapterId, chapter.data()!.title, doc.title, type, "next");
    }
  }
  if (tasks.length) await ref.set({ day: today, tasks, createdAt: Timestamp.now() });
  return { day: today, tasks };
}

async function weakConcepts(uid: string) {
  const missed = await user(uid).collection("concepts").where("wrong", ">", 0).orderBy("wrong", "desc").limit(60).get();
  return missed.docs.map((d) => d.data()).filter((c) => c.wrong >= 2 && c.wrong >= c.right).map(strength).sort((a, b) => a.accuracy - b.accuracy);
}
const strength = (c: Data) => ({
  name: c.name as string, chapterId: c.chapterId as string, documentId: c.documentId as string, chapterTitle: c.chapterTitle as string,
  accuracy: Math.round((c.right / Math.max(1, c.right + c.wrong)) * 100), attempts: c.right + c.wrong,
});

export async function analytics(caller: Caller) {
  const { uid } = caller;
  const today = dayIn(caller.timezone);
  const since = daysAgo(today, 27);
  const [me, daily, badges, best, weak] = await Promise.all([
    profile(caller),
    user(uid).collection("daily").where("day", ">=", since).get(),
    achievements(uid),
    user(uid).collection("concepts").where("right", ">", 0).orderBy("right", "desc").limit(30).get(),
    weakConcepts(uid),
  ]);
  const byDay = new Map(daily.docs.map((d) => [d.id, d.data()]));
  const days = Array.from({ length: 28 }, (_, i) => {
    const day = daysAgo(today, 27 - i);
    const d = byDay.get(day) ?? {};
    return { day, games: d.games ?? 0, xp: d.xp ?? 0, minutes: Math.round(((d.readingSeconds ?? 0) + (d.listeningSeconds ?? 0)) / 60), correct: d.correct ?? 0, incorrect: d.incorrect ?? 0 };
  });
  return {
    profile: me, days, achievements: badges, needsRevision: weak.slice(0, 8),
    strongest: best.docs.map((d) => strength(d.data())).filter((c) => c.accuracy >= 70).sort((a, b) => b.accuracy - a.accuracy || b.attempts - a.attempts).slice(0, 6),
  };
}

/** Reported by the app, so it counts toward time and streaks but never toward XP or unlocks. */
export async function recordActivity(caller: Caller, chapterId: string, kind: "read" | "listen", seconds: number) {
  const { uid } = caller;
  await requireUnlocked(uid, chapterId);
  const today = dayIn(caller.timezone);
  const field = kind === "read" ? "readingSeconds" : "listeningSeconds";
  const u = user(uid);
  await u.firestore.runTransaction(async (tx) => {
    const me = (await tx.get(u)).data()!;
    const streak = nextStreak(me.readingStreak, me.lastActiveDay, today);
    tx.set(u, { readingStreak: streak, longestStreak: Math.max(me.longestStreak ?? 0, streak), lastActiveDay: today, stats: { [field]: FieldValue.increment(seconds) } }, { merge: true });
    tx.set(u.collection("daily").doc(today), { day: today, [field]: FieldValue.increment(seconds) }, { merge: true });
    tx.set(u.collection("readingSessions").doc(), {
      documentId: documentIdOf(chapterId), chapterId, kind, startedAt: Timestamp.fromMillis(Date.now() - seconds * 1000), endedAt: Timestamp.now(), duration: seconds,
    });
  });
  return { ok: true };
}
