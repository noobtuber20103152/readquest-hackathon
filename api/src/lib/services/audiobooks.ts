import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { speech } from "../ai/sarvam-speech";
import { env } from "../env";
import { ApiError, notFound } from "../errors";
import { spendDailyQuota, type Caller } from "../http";
import { LANGUAGES } from "../languages";
import { audiobookIdFor, audiobookRef, chapterIdWithin, chapterRef, documentIdOf, documentRef, user } from "../paths";
import { files, readJson, storage } from "../storage";
import { enqueue, resumeIfStalled, type JobContext } from "./jobs";
import type { StoredChapter } from "./pipeline";
import { requireUnlocked } from "./progress";
import { paragraphsOf, savedParagraphs, translateText } from "./reading";

interface Segment {
  index: number;
  duration: number;
  characters: number;
}

const storedChapter = (uid: string, chapterId: string) => readJson<StoredChapter>(files.chapter(uid, documentIdOf(chapterId), chapterId));

/** The languages a chapter can be heard in, the book's own first, and the one heard last. */
export async function audiobookLanguages(uid: string, chapterId: string) {
  const { chapter } = await requireUnlocked(uid, chapterId);
  const [{ language: original }, made, doc] = await Promise.all([
    storedChapter(uid, chapterId), user(uid).collection("audiobooks").where("chapterId", "==", chapterId).get(), documentRef(uid, documentIdOf(chapterId)).get(),
  ]);
  const chosen = doc.data()?.readLanguage as string | null | undefined;
  const books = made.docs.map((d) => d.data());
  const usedAt = (b: FirebaseFirestore.DocumentData) => (b.playedAt ?? b.createdAt).toMillis() as number;
  const latest = books.filter((b) => b.generationStatus !== "failed").sort((a, b) => usedAt(b) - usedAt(a))[0];
  return {
    title: chapter.title as string,
    original,
    last: (latest?.language ?? null) as string | null,
    // What to offer first: the language the reader chose for the whole book.
    preferred: chosen && speech().supports(chosen) ? chosen : ((latest?.language ?? original) as string),
    languages: LANGUAGES.filter((l) => speech().supports(l.code))
      .map((l) => ({ ...l, status: (books.find((b) => b.language === l.code)?.generationStatus ?? "none") as string }))
      .sort((a, b) => Number(b.code === original) - Number(a.code === original)),
  };
}

/** Without a language, the audio is in the book's own. */
export async function requestAudiobook(caller: Caller, chapterId: string, wanted?: string) {
  const { uid } = caller;
  await requireUnlocked(uid, chapterId);
  const chapter = (await chapterRef(uid, chapterId).get()).data()!;
  const { language: original } = await storedChapter(uid, chapterId);
  const language = wanted ?? original;
  const id = audiobookIdFor(chapterId, language, original);
  const ref = audiobookRef(uid, id);
  const existing = (await ref.get()).data();
  if (existing && existing.generationStatus !== "failed") return audiobookStatus(uid, id);
  if (!speech().supports(language)) throw new ApiError(422, "language_unsupported", "Audio isn't available in that language yet.");
  await spendDailyQuota(uid, "audiobooks", env().AUDIOBOOKS_PER_DAY);
  await ref.set({
    documentId: documentIdOf(chapterId), chapterId, title: chapter.title, chapterNumber: chapter.chapterNumber, language, provider: speech().name, voice: speech().voice,
    generationStatus: "queued", progress: 0, segments: existing?.segments ?? [], duration: 0, position: 0, error: null, createdAt: Timestamp.now(),
  });
  await markChapter(uid, id, "generating");
  await enqueue("audiobook", uid, id);
  return audiobookStatus(uid, id);
}

/** A chapter shows the state of the audio in its own language only. */
async function markChapter(uid: string, id: string, audiobookStatus: "generating" | "completed" | "failed") {
  if (id === chapterIdWithin(id)) await chapterRef(uid, id).update({ audiobookStatus });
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

export async function runAudiobookJob({ uid, targetId: id, checkpoint }: JobContext) {
  const ref = audiobookRef(uid, id);
  const book = (await ref.get()).data();
  if (!book) return;
  const { documentId, language } = book;
  const chapterId = chapterIdWithin(id);
  const chapter = await storedChapter(uid, chapterId);
  const translated = language !== chapter.language;
  // Translating is the quicker half, so it fills the first fifth of the bar.
  const share = translated ? 20 : 0;
  await ref.update({ generationStatus: "generating" });
  const other = translated ? await translateText(uid, chapterId, language, checkpoint, (done) => ref.update({ progress: Math.round(done * share) })) : null;
  const parts = splitForSpeech(other ? other.paragraphs.join("\n\n") : chapter.text, speech().maxChars);
  // Anything recorded before this translation existed was read from different words.
  const done = new Map((other?.fresh ? [] : (book.segments as Segment[])).map((s) => [s.index, s]));
  for (const [index, part] of parts.entries()) {
    if (done.has(index)) continue;
    checkpoint();
    const audio = await speech().generateSpeech(part, language);
    await storage().save(files.audio(uid, documentId, id, index), audio, "audio/mpeg");
    done.set(index, { index, duration: mp3Duration(audio), characters: part.length });
    const segments = [...done.values()].sort((a, b) => a.index - b.index);
    await ref.update({ segments, progress: Math.round(share + (done.size / parts.length) * (100 - share)) });
  }
  const duration = [...done.values()].reduce((sum, s) => sum + s.duration, 0);
  await ref.update({ generationStatus: "completed", progress: 100, duration, completedAt: Timestamp.now() });
  await markChapter(uid, id, "completed");
}

export async function failAudiobook(uid: string, id: string, error: unknown) {
  await audiobookRef(uid, id).update({ generationStatus: "failed", error });
  await markChapter(uid, id, "failed");
}

export async function savePosition(uid: string, id: string, position: number) {
  const ref = audiobookRef(uid, id);
  const book = (await ref.get()).data();
  if (!book) throw notFound("That audiobook");
  await ref.update({ position: Math.min(position, book.duration), playedAt: FieldValue.serverTimestamp() });
  return { ok: true };
}

/** The words of a recording, and roughly when each paragraph is spoken. Speech keeps a steady pace, so letters stand in for time. */
export async function audiobookScript(uid: string, id: string) {
  const book = (await audiobookRef(uid, id).get()).data();
  if (!book) throw notFound("That audiobook");
  const chapterId = chapterIdWithin(id);
  const chapter = await storedChapter(uid, chapterId);
  const text = book.language === chapter.language ? chapter.text : (await savedParagraphs(uid, chapterId, book.language)).join("\n\n");
  const parts = speechParts(text, speech().maxChars);
  let elapsed = 0;
  const starts: { paragraph: number; at: number }[] = [];
  for (const s of (book.segments as Segment[]) ?? []) {
    const part = parts[s.index];
    for (const m of part?.marks ?? []) {
      if (starts.at(-1)?.paragraph !== m.paragraph) starts.push({ paragraph: m.paragraph, at: Math.round((elapsed + (m.at / part.text.length) * s.duration) * 10) / 10 });
    }
    elapsed += s.duration;
  }
  return { paragraphs: paragraphsOf(text), starts };
}

interface SpeechPart {
  text: string;
  /** Where each paragraph begins in the text. */
  marks: { paragraph: number; at: number }[];
}
/** Splits at sentence ends and cleans text that reads badly aloud. */
export const splitForSpeech = (text: string, maxChars: number) => speechParts(text, maxChars).map((p) => p.text);
export function speechParts(text: string, maxChars: number): SpeechPart[] {
  const cleaned = (paragraph: string) => paragraph
    .replace(/https?:\/\/\S+/g, "").replace(/\[\d+(?:[,–-]\s?\d+)*\]/g, "")
    // Sarvam reads long numbers correctly only with separators. Years stay as they are.
    .replace(/(?<![\d.,])\d{5,}(?![\d.,]*\d)/g, (n) => Number(n).toLocaleString("en-IN"))
    .replace(/ {2,}/g, " ");
  const sentences = paragraphsOf(text).flatMap((p, paragraph) =>
    cleaned(p).split(/(?<=[.!?।]["”’)]?) +/).map((s) => ({ paragraph, sentence: s.trim() })).filter((s) => /[\p{L}\p{N}]/u.test(s.sentence)));
  const parts: SpeechPart[] = [];
  let current = "";
  let marks: SpeechPart["marks"] = [];
  const push = () => {
    if (current) parts.push({ text: current, marks });
    current = "";
    marks = [];
  };
  const mark = (paragraph: number, at: number) => {
    if (marks.at(-1)?.paragraph !== paragraph) marks.push({ paragraph, at });
  };
  for (const { paragraph, sentence } of sentences) {
    for (let rest = sentence; rest; ) {
      if (rest.length > maxChars) {
        push();
        const cut = rest.lastIndexOf(" ", maxChars);
        const at = cut > 0 ? cut : maxChars;
        parts.push({ text: rest.slice(0, at), marks: [{ paragraph, at: 0 }] });
        rest = rest.slice(at).trim();
        continue;
      }
      if (current.length + rest.length + 1 > maxChars) push();
      current += current ? " " : "";
      mark(paragraph, current.length);
      current += rest;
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
