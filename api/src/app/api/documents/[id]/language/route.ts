import { z } from "zod";
import { body, route } from "@/lib/http";
import { LANGUAGES } from "@/lib/languages";
import { getDocument } from "@/lib/services/library";
import { setBookLanguage } from "@/lib/services/translations";

const request = z.object({ language: z.enum(LANGUAGES.map((l) => l.code)) });
/** Chooses the one language a book is read, heard and played in. */
export const POST = route<{ id: string }>(async ({ req, params, caller }) => {
  await setBookLanguage(caller.uid, params.id, (await body(req, request)).language);
  return getDocument(caller.uid, params.id);
});
