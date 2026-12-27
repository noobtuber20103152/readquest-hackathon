import { createHash } from "node:crypto";
import { speech } from "../ai/sarvam-speech";
import type { SpeechStyle } from "../ai/types";
import { env } from "../env";
import { ApiError, notFound } from "../errors";
import { engineFor } from "../games/engines";
import type { Clip } from "../games/types";
import { spendDailyQuota } from "../http";
import { documentRef, parseGameId, sessionRef } from "../paths";
import { files, storage } from "../storage";

const STYLES: Record<Clip["voice"], SpeechStyle> = {
  rapper: { voice: "rapper", pace: 1.1, expression: 0.8 },
  host: { voice: "host", pace: 1, expression: 0.8 },
  narrator: { voice: "narrator", pace: 0.95, expression: 0.8 },
};

/** Finds a spoken line's recording, making it the first time. The same words are only ever recorded once. */
async function recording(uid: string, gameId: string, sessionId: string, key: string): Promise<string> {
  const { documentId, gameType } = parseGameId(gameId);
  const [session, doc] = await Promise.all([sessionRef(uid, sessionId).get(), documentRef(uid, documentId).get()]);
  const s = session.data();
  if (!s || s.gameId !== gameId || !doc.exists) throw notFound("That game session");
  const clip = engineFor(gameType).clip?.(JSON.parse(s.content), JSON.parse(s.state), key);
  if (!clip) throw notFound("That line");
  const language = clip.hinglish ? "hi" : ((s.language ?? doc.data()!.language) as string);
  if (!speech().supports(language)) throw new ApiError(422, "language_unsupported", "Audio isn't available in this book's language yet.");
  const hash = createHash("sha256").update(JSON.stringify([clip.text, clip.voice, language, env().SARVAM_TTS_MODEL])).digest("hex").slice(0, 32);
  const file = files.line(uid, documentId, hash);
  if ((await storage().size(file)) === null) {
    await spendDailyQuota(uid, "game-lines", env().GAME_LINES_PER_DAY);
    await storage().save(file, await speech().generateSpeech(clip.text, language, STYLES[clip.voice]), "audio/mpeg");
  }
  return file;
}

export async function lineUrl(uid: string, gameId: string, sessionId: string, key: string) {
  const url = await storage().readUrl(await recording(uid, gameId, sessionId, key));
  // Without signed URLs the app plays through the API, sending its own token.
  return { url: url ?? `/api/games/${gameId}/lines/${key}/audio?session=${sessionId}`, needsAuth: !url };
}
export const readLineAudio = async (uid: string, gameId: string, sessionId: string, key: string) => storage().read(await recording(uid, gameId, sessionId, key));
