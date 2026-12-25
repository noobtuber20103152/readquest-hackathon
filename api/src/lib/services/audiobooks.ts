import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { speech } from "../ai/sarvam-speech";
import { env } from "../env";
import { ApiError, notFound } from "../errors";
import { spendDailyQuota, type Caller } from "../http";
import { audiobookRef, chapterRef, documentIdOf } from "../paths";
import { files, readJson, storage } from "../storage";
import { enqueue, resumeIfStalled, type JobContext } from "./jobs";
import type { StoredChapter } from "./pipeline";
import { requireUnlocked } from "./progress";

interface Segment {
  index: number;
  duration: number;
  characters: number;
}

export async function requestAudiobook(caller: Caller, chapterId: string) {
  const { uid } = caller;
  await requireUnlocked(uid, chapterId);
  const chapter = (await chapterRef(uid, chapterId).get()).data()!;
  const ref = audiobookRef(uid, chapterId);
  const existing = (await ref.get()).data();
  if (existing && existing.generationStatus !== "failed") return audiobookStatus(uid, chapterId);
  const { language } = await readJson<StoredChapter>(files.chapter(uid, documentIdOf(chapterId), chapterId));
  if (!speech().supports(language)) throw new ApiError(422, "language_unsupported", "Audio isn't available in this chapter's language yet.");
  await spendDailyQuota(uid, "audiobooks", env().AUDIOBOOKS_PER_DAY);
  await ref.set({
    documentId: documentIdOf(chapterId), chapterId, title: chapter.title, chapterNumber: chapter.chapterNumber, language, provider: speech().name, voice: speech().voice,
    generationStatus: "queued", progress: 0, segments: existing?.segments ?? [], duration: 0, position: 0, error: null, createdAt: Timestamp.now(),
  });
  await chapterRef(uid, chapterId).update({ audiobookStatus: "generating" });
  await enqueue("audiobook", uid, chapterId);
  return audiobookStatus(uid, chapterId);
}

export async function audiobookStatus(uid: string, id: string) {
  const book = (await audiobookRef(uid, id).get()).data();
  if (!book) throw notFound("That audiobook");
  if (book.generationStatus === "queued" || book.generationStatus === "generating") await resumeIfStalled("audiobook", uid, id);
  const { segments, ...rest } = book;
  const done = book.generationStatus === "completed";
  return {
    id, ...rest,
    segments: !done ? [] : await Promise.all((segments as Segment[]).map(async (s) => {
      const url = await storage().readUrl(files.audio(uid, book.documentId, id, s.index));
      // Without signed URLs the app plays through the API, sending its own token.
      return { index: s.index, duration: s.duration, url: url ?? `/api/audiobooks/${id}/segments/${s.index}`, needsAuth: !url };
    })),
  };
}

export async function runAudiobookJob({ uid, targetId: chapterId, checkpoint }: JobContext) {
  const ref = audiobookRef(uid, chapterId);
  const book = (await ref.get()).data();
  if (!book) return;
  const documentId = documentIdOf(chapterId);
  const { text, language } = await readJson<StoredChapter>(files.chapter(uid, documentId, chapterId));
  const parts = splitForSpeech(text, speech().maxChars);
  const done = new Map((book.segments as Segment[]).map((s) => [s.index, s]));
  await ref.update({ generationStatus: "generating" });
  for (const [index, part] of parts.entries()) {
    if (done.has(index)) continue;
    checkpoint();
    const audio = await speech().generateSpeech(part, language);
    await storage().save(files.audio(uid, documentId, chapterId, index), audio, "audio/mpeg");
    done.set(index, { index, duration: mp3Duration(audio), characters: part.length });
    const segments = [...done.values()].sort((a, b) => a.index - b.index);
    await ref.update({ segments, progress: Math.round((done.size / parts.length) * 100) });
  }
  const duration = [...done.values()].reduce((sum, s) => sum + s.duration, 0);
  await ref.update({ generationStatus: "completed", progress: 100, duration, completedAt: Timestamp.now() });
  await chapterRef(uid, chapterId).update({ audiobookStatus: "completed" });
}

export async function failAudiobook(uid: string, chapterId: string, error: unknown) {
  await audiobookRef(uid, chapterId).update({ generationStatus: "failed", error });
  await chapterRef(uid, chapterId).update({ audiobookStatus: "failed" });
}

export async function savePosition(uid: string, id: string, position: number) {
  const ref = audiobookRef(uid, id);
  const book = (await ref.get()).data();
  if (!book) throw notFound("That audiobook");
  await ref.update({ position: Math.min(position, book.duration), playedAt: FieldValue.serverTimestamp() });
  return { ok: true };
}

/** Splits at sentence ends and cleans text that reads badly aloud. */
export function splitForSpeech(text: string, maxChars: number): string[] {
  const clean = text
    .replace(/\n{2,}/g, "¶").replace(/\n/g, " ")
    .replace(/https?:\/\/\S+/g, "").replace(/\[\d+(?:[,–-]\s?\d+)*\]/g, "")
    // Sarvam reads long numbers correctly only with separators. Years stay as they are.
    .replace(/(?<![\d.,])\d{5,}(?![\d.,]*\d)/g, (n) => Number(n).toLocaleString("en-IN"))
    .replace(/ {2,}/g, " ");
  const sentences = clean.split(/(?<=[.!?।]["”’)]?) +|¶/).map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s));
  const parts: string[] = [];
  let current = "";
  const push = () => {
    if (current) parts.push(current);
    current = "";
  };
  for (const sentence of sentences) {
    for (let rest = sentence; rest; ) {
      if (rest.length > maxChars) {
        push();
        const cut = rest.lastIndexOf(" ", maxChars);
        const at = cut > 0 ? cut : maxChars;
        parts.push(rest.slice(0, at));
        rest = rest.slice(at).trim();
        continue;
      }
      if (current.length + rest.length + 1 > maxChars) push();
      current += (current ? " " : "") + rest;
      rest = "";
    }
  }
  push();
  return parts;
}

const BITRATES: Record<string, number[]> = {
  "1": [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  "2": [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
/** Exact length in seconds, found by walking the MP3 frame headers. */
export function mp3Duration(data: Buffer): number {
  let at = 0;
  if (data.subarray(0, 3).toString("latin1") === "ID3") at = 10 + ((data[6] & 127) << 21) + ((data[7] & 127) << 14) + ((data[8] & 127) << 7) + (data[9] & 127);
  let seconds = 0;
  while (at + 4 <= data.length) {
    const version = (data[at + 1] >> 3) & 3; // 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5
    const rateIndex = (data[at + 2] >> 2) & 3;
    const bitrate = BITRATES[version === 3 ? "1" : "2"][data[at + 2] >> 4];
    if (data[at] !== 0xff || (data[at + 1] & 0xe0) !== 0xe0 || version === 1 || ((data[at + 1] >> 1) & 3) !== 1 || rateIndex === 3 || !bitrate) {
      at++;
      continue;
    }
    const rate = [44100, 48000, 32000][rateIndex] / (version === 3 ? 1 : version === 2 ? 2 : 4);
    const samples = version === 3 ? 1152 : 576;
    seconds += samples / rate;
    at += Math.floor(((samples / 8) * bitrate * 1000) / rate) + ((data[at + 2] >> 1) & 1);
  }
  return Math.round(seconds * 100) / 100;
}
