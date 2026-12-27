import { after } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { db } from "../firebase";
import { env } from "../env";
import { ProcessingError } from "../errors";
import { jobs } from "../paths";
import { runAudiobookJob, failAudiobook } from "./audiobooks";
import { runDocumentJob, runGamesJob, failDocument } from "./pipeline";
import { failText, runTextJob } from "./reading";
import { failTranslation, runTranslationJob } from "./translations";

export type JobKind = "document" | "audiobook" | "games" | "translation" | "text";
export interface JobContext {
  uid: string;
  targetId: string;
  /** Throws `Yield` when this run is out of time. Call it between checkpointed steps. */
  checkpoint(): void;
  /** Call after saving a finished step, so a long book is not given up on because of unrelated interruptions. */
  progressed(): Promise<void>;
}
class Yield extends Error {}

const LEASE_MS = 90_000;
const MAX_CRASHES = 3;
/** For one reader. The others wait, because a shelf of books at once would run into the AI service's rate limit. */
const BOOKS_AT_ONCE = 2;
const idFor = (kind: JobKind, uid: string, targetId: string) => `${kind}_${uid}_${targetId}`;

/** Queues work. One job exists per target, so asking twice never processes something twice. */
export async function enqueue(kind: JobKind, uid: string, targetId: string) {
  const id = idFor(kind, uid, targetId);
  await db().runTransaction(async (tx) => {
    const job = (await tx.get(jobs().doc(id))).data();
    if (job && (job.status === "queued" || (job.status === "running" && job.leaseUntil.toMillis() > Date.now()))) return;
    tx.set(jobs().doc(id), { kind, uid, targetId, status: "queued", crashes: 0, leaseUntil: null, updatedAt: Timestamp.now() });
  });
  after(() => runJob(id));
}

/** Called while the app polls: picks up a job whose worker died or never started. */
export async function resumeIfStalled(kind: JobKind, uid: string, targetId: string) {
  const id = idFor(kind, uid, targetId);
  const job = (await jobs().doc(id).get()).data();
  if (job && claimable(job, 20_000)) after(() => runJob(id));
}
function claimable(job: FirebaseFirestore.DocumentData, queuedGraceMs = 0) {
  if (job.status === "queued") return Date.now() - job.updatedAt.toMillis() >= queuedGraceMs;
  return job.status === "running" && job.leaseUntil.toMillis() < Date.now();
}

export async function runPendingJobs() {
  const pending = await jobs().where("status", "in", ["queued", "running"]).limit(20).get();
  const ready = pending.docs.filter((d) => claimable(d.data())).sort((a, b) => a.data().updatedAt.toMillis() - b.data().updatedAt.toMillis()).map((d) => d.id);
  // Claimed in turn to respect the limit, then run side by side so several long books still fit in one short run.
  const running: Promise<void>[] = [];
  for (const id of ready) {
    const job = await claim(id);
    if (job) running.push(work(id, job));
  }
  await Promise.all(running);
  return ready.length;
}

export async function runJob(id: string): Promise<void> {
  const job = await claim(id);
  if (job) await work(id, job);
}

interface Job {
  kind: JobKind;
  uid: string;
  targetId: string;
  crashes: number;
}
/** Marks a job as running, unless something else has it or the reader's other books come first. */
function claim(id: string): Promise<Job | null> {
  const ref = jobs().doc(id);
  return db().runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data || !claimable(data)) return null;
    if (data.kind === "document") {
      const running = await tx.get(jobs().where("uid", "==", data.uid).where("kind", "==", "document").where("status", "==", "running"));
      if (running.docs.filter((d) => d.id !== id && !claimable(d.data())).length >= BOOKS_AT_ONCE) return null; // Stays queued.
    }
    const crashes = data.crashes + (data.status === "running" ? 1 : 0);
    tx.update(ref, { status: "running", crashes, leaseUntil: Timestamp.fromMillis(Date.now() + LEASE_MS), updatedAt: Timestamp.now() });
    return { ...data, crashes } as unknown as Job;
  });
}

async function work(id: string, job: Job): Promise<void> {
  const ref = jobs().doc(id);
  const heartbeat = setInterval(() => {
    ref.update({ leaseUntil: Timestamp.fromMillis(Date.now() + LEASE_MS) }).catch(() => {});
  }, LEASE_MS / 3);
  // Only serverless hosts need short runs. There, the next slice starts through /api/jobs/run.
  const sliced = !!(env().PUBLIC_API_URL && env().CRON_SECRET);
  const deadline = sliced ? Date.now() + env().JOB_BUDGET_MS : Infinity;
  let started = false;
  const ctx: JobContext = {
    uid: job.uid,
    targetId: job.targetId,
    checkpoint() {
      // Every run gets through at least one step, so a slow start can't make the job hand over forever.
      if (started && Date.now() > deadline) throw new Yield();
      started = true;
    },
    async progressed() {
      if (job.crashes) await ref.update({ crashes: 0 });
    },
  };
  try {
    if (job.crashes > MAX_CRASHES) throw new ProcessingError("worker_crashed", "Processing kept stopping unexpectedly. Try again.");
    if (job.kind === "document") await runDocumentJob(ctx);
    else if (job.kind === "games") await runGamesJob(ctx);
    else if (job.kind === "translation") await runTranslationJob(ctx);
    else if (job.kind === "text") await runTextJob(ctx);
    else await runAudiobookJob(ctx);
    await ref.update({ status: "completed", updatedAt: Timestamp.now() });
  } catch (e) {
    if (e instanceof Yield) {
      await ref.update({ status: "queued", updatedAt: Timestamp.now() });
      await handOver();
      return;
    }
    const known = e instanceof ProcessingError;
    if (!known) console.error(`Job ${job.kind} failed:`, e instanceof Error ? `${e.name}: ${e.message.slice(0, 300)}` : "unknown");
    const error = known
      ? { code: e.code, message: e.message, retryable: e.retryable }
      : { code: "internal", message: "Something went wrong while processing. Try again.", retryable: true };
    await ref.update({ status: "failed", error, updatedAt: Timestamp.now() });
    // The document or chapter may have been deleted meanwhile, which is fine.
    if (job.kind === "document") await failDocument(job.uid, job.targetId, error).catch(() => {});
    if (job.kind === "audiobook") await failAudiobook(job.uid, job.targetId, error).catch(() => {});
    if (job.kind === "text") await failText(job.uid, job.targetId, error).catch(() => {});
    if (job.kind === "translation") await failTranslation(job.uid, job.targetId, error).catch(() => {});
  } finally {
    clearInterval(heartbeat);
  }
  if (job.kind !== "document") return;
  const waiting = await jobs().where("uid", "==", job.uid).where("kind", "==", "document").where("status", "==", "queued").limit(1).get();
  if (!waiting.empty) await (sliced ? handOver() : runPendingJobs());
}

/** Starts a fresh run for whatever is waiting. */
const handOver = () =>
  fetch(`${env().PUBLIC_API_URL!.replace(/\/$/, "")}/api/jobs/run`, {
    method: "POST", headers: { Authorization: `Bearer ${env().CRON_SECRET}` }, signal: AbortSignal.timeout(5000),
  }).catch(() => {}); // The scheduled run picks it up if this call is lost.
