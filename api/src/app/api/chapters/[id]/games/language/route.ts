import { z } from "zod";
import { body, route } from "@/lib/http";
import { LANGUAGES } from "@/lib/languages";
import { chapterDetail } from "@/lib/services/chapters";
import { setGameLanguage } from "@/lib/services/translations";

export const maxDuration = 300;
const request = z.object({ language: z.enum(LANGUAGES.map((l) => l.code)) });
/** Chooses the language of the book's games, and starts on this chapter's. */
export const POST = route<{ id: string }>(async ({ req, params, caller }) => {
  await setGameLanguage(caller.uid, params.id, (await body(req, request)).language);
  return chapterDetail(caller.uid, params.id);
});
