import { z } from "zod";
import { body, route } from "@/lib/http";
import { LANGUAGES } from "@/lib/languages";
import { chapterText, setReadingLanguage } from "@/lib/services/reading";

export const maxDuration = 300;
const request = z.object({ language: z.enum(LANGUAGES.map((l) => l.code)) });
/** Chooses the language the book is read in, and starts on this chapter. */
export const POST = route<{ id: string }>(async ({ req, params, caller }) => {
  await setReadingLanguage(caller.uid, params.id, (await body(req, request)).language);
  return chapterText(caller.uid, params.id);
});
