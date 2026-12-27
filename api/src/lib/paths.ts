import { db } from "./firebase";
import { notFound } from "./errors";
import { LANGUAGES } from "./languages";
import { GAME_TYPES, type GameType } from "./games/types";

// IDs carry their parents, so /chapters/:id and /games/:id resolve without a cross-user query.
//   document  d<random>          chapter  <document>-c001          game  <chapter>-wordle          translation  <chapter>-hi
const DOC = /^d[a-z0-9]{12,32}$/;
const CHAPTER = /^(d[a-z0-9]{12,32})-c\d{3}$/;

export const user = (uid: string) => db().collection("users").doc(uid);
export const documents = (uid: string) => user(uid).collection("documents");
export function documentRef(uid: string, id: string) {
  if (!DOC.test(id)) throw notFound("That document");
  return documents(uid).doc(id);
}
export function documentIdOf(chapterId: string): string {
  const m = CHAPTER.exec(chapterId);
  if (!m) throw notFound("That chapter");
  return m[1];
}
export const chapters = (uid: string, documentId: string) => documentRef(uid, documentId).collection("chapters");
export const chapterRef = (uid: string, chapterId: string) => chapters(uid, documentIdOf(chapterId)).doc(chapterId);
export const chapterIdFor = (documentId: string, n: number) => `${documentId}-c${String(n).padStart(3, "0")}`;
export const gameIdFor = (chapterId: string, type: GameType) => `${chapterId}-${type}`;
export function parseGameId(gameId: string): { chapterId: string; documentId: string; gameType: GameType } {
  const type = GAME_TYPES.find((t) => gameId.endsWith(`-${t}`));
  if (!type) throw notFound("That game");
  const chapterId = gameId.slice(0, -(type.length + 1));
  return { chapterId, documentId: documentIdOf(chapterId), gameType: type };
}
export const gameRef = (uid: string, gameId: string) => chapterRef(uid, parseGameId(gameId).chapterId).collection("games").doc(gameId);
export const progressRef = (uid: string, chapterId: string) => user(uid).collection("chapterProgress").doc(chapterId);
export const queueRef = (uid: string, chapterId: string) => user(uid).collection("gameQueues").doc(chapterId);
export const sessionRef = (uid: string, id: string) => {
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) throw notFound("That game session");
  return user(uid).collection("gameSessions").doc(id);
};
/** A chapter's audio or games in another language, such as `d…-c001-hi`. */
export const translatedIdFor = (chapterId: string, language: string) => `${chapterId}-${language}`;
/** In the book's own language an audiobook shares its chapter's ID. */
export const audiobookIdFor = (chapterId: string, language: string, original: string) => (language === original ? chapterId : translatedIdFor(chapterId, language));
export function chapterIdWithin(id: string): string {
  const language = LANGUAGES.find((l) => id.endsWith(`-${l.code}`));
  const chapterId = language ? id.slice(0, -(language.code.length + 1)) : id;
  documentIdOf(chapterId);
  return chapterId;
}
export const audiobookRef = (uid: string, id: string) => {
  chapterIdWithin(id);
  return user(uid).collection("audiobooks").doc(id);
};
export const jobs = () => db().collection("jobs");
