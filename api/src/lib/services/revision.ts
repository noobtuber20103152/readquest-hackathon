import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { ApiError, notFound } from "../errors";
import { normalize } from "../games/grounding";
import type { ChapterKnowledge } from "../games/knowledge";
import { shuffle } from "../games/random";
import { levelFor, nextStreak } from "../games/rewards";
import { dayIn, type Caller } from "../http";
import { chapterRef, documentIdOf, translatedIdFor, user } from "../paths";
import { files, readJson } from "../storage";

/** Short enough for two minutes. */
const QUESTIONS = 5;
const XP_EACH = 5;
interface RevisionQuestion {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
  concept: string;
  conceptId: string | null;
  chapterId: string;
  chapterTitle: string;
}
interface Weak {
  id: string;
  name: string;
  chapterId: string;
  chapterTitle: string;
}
const revisions = (uid: string) => user(uid).collection("revisions");

/** Ideas missed at least as often as they were remembered, the most missed first. */
export async function ideasToRevise(uid: string): Promise<Weak[]> {
  const missed = await user(uid).collection("concepts").where("wrong", ">", 0).orderBy("wrong", "desc").limit(40).get();
  return missed.docs.filter((d) => d.data().wrong > d.data().right).map((d) => ({ id: d.id, name: d.data().name, chapterId: d.data().chapterId, chapterTitle: d.data().chapterTitle }));
}

/** Builds a quick quiz from material the chapters already have, so it costs nothing to make. */
export async function startRevision(uid: string) {
  const weak = await ideasToRevise(uid);
  if (!weak.length) throw new ApiError(409, "nothing_to_revise", "There's nothing to revise right now. Play a game first.");
  const questions: RevisionQuestion[] = [];
  const spare: RevisionQuestion[] = [];
  for (const chapterId of [...new Set(weak.map((w) => w.chapterId))].slice(0, 3)) {
    const chapter = (await chapterRef(uid, chapterId).get()).data();
    if (!chapter) continue;
    const chosen = chapter.gameLanguage as string | null | undefined;
    const id = chosen && chapter.translations?.[chosen]?.status === "ready" ? translatedIdFor(chapterId, chosen) : chapterId;
    const knowledge = await readJson<ChapterKnowledge>(files.knowledge(uid, documentIdOf(chapterId), id));
    const ideas = weak.filter((w) => w.chapterId === chapterId);
    for (const q of shuffle(knowledge.questions, Math.random)) {
      const about = [q.concept, q.correct].map(normalize);
      const idea = ideas.find((w) => about.includes(normalize(w.name)));
      const options = shuffle([q.correct, ...q.distractors], Math.random);
      const made = { question: q.question, options, answer: options.indexOf(q.correct), explanation: q.explanation, concept: idea?.name ?? q.concept, conceptId: idea?.id ?? null, chapterId, chapterTitle: chapter.title as string };
      (idea && !questions.some((x) => x.conceptId === idea.id) ? questions : spare).push(made);
    }
  }
  const picked = [...questions.slice(0, QUESTIONS), ...spare.filter((q) => q.conceptId), ...spare.filter((q) => !q.conceptId)].slice(0, QUESTIONS);
  if (!picked.length) throw new ApiError(409, "nothing_to_revise", "There's nothing to revise right now. Play a game first.");
  const ref = revisions(uid).doc();
  await ref.set({ questions: picked, answers: [], finished: false, createdAt: Timestamp.now() });
  return { id: ref.id, questions: picked.map(({ question, options, concept, chapterId, chapterTitle }) => ({ question, options, concept, chapterId, chapterTitle })) };
}

/** Checks one answer. The last one finishes the round, which counts for the day's streak. */
export async function answerRevision({ uid, timezone }: Caller, id: string, index: number, option: number) {
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) throw notFound("That round");
  const ref = revisions(uid).doc(id);
  const today = dayIn(timezone);
  const u = user(uid);
  return ref.firestore.runTransaction(async (tx) => {
    const [round, meSnap] = await tx.getAll(ref, u);
    if (!round.exists) throw notFound("That round");
    const { questions, answers } = round.data() as { questions: RevisionQuestion[]; answers: number[] };
    if (index > answers.length || !questions[index]) throw new ApiError(409, "wrong_question", "Answer the questions in order.");
    const all = index < answers.length ? answers : [...answers, option]; // A repeated request gets the first answer's result.
    const right = all.filter((a, i) => a === questions[i].answer).length;
    const finished = all.length === questions.length;
    const q = questions[index];
    const result = { correct: all[index] === q.answer, answer: q.answer, explanation: q.explanation, finished, right, total: questions.length, xpEarned: finished ? right * XP_EACH : 0 };
    if (index < answers.length) return result;
    const conceptRef = q.conceptId ? u.collection("concepts").doc(q.conceptId) : null;
    tx.update(ref, { answers: all, finished });
    if (conceptRef) tx.set(conceptRef, { [result.correct ? "right" : "wrong"]: FieldValue.increment(1), lastSeen: Timestamp.now() }, { merge: true });
    if (finished) {
      const me = meSnap.data()!;
      const streak = nextStreak(me.readingStreak, me.lastActiveDay, today);
      const totalXP = me.totalXP + result.xpEarned;
      tx.set(u, { totalXP, currentLevel: levelFor(totalXP), readingStreak: streak, longestStreak: Math.max(me.longestStreak ?? 0, streak), lastActiveDay: today }, { merge: true });
      tx.set(u.collection("daily").doc(today), { day: today, xp: FieldValue.increment(result.xpEarned), correct: FieldValue.increment(right), incorrect: FieldValue.increment(all.length - right) }, { merge: true });
    }
    return result;
  });
}
