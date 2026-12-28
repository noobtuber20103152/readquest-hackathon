import { z } from "zod";
import { body, route } from "@/lib/http";
import { LANGUAGES } from "@/lib/languages";
import { user } from "@/lib/paths";
import { profile } from "@/lib/services/dashboard";
import { chooseLanguage } from "@/lib/services/reader";

const request = z.object({ displayName: z.string().trim().min(1).max(60).optional(), language: z.enum(LANGUAGES.map((l) => l.code)).optional() });
export const GET = route(({ caller }) => profile(caller));
export const PATCH = route(async ({ req, caller }) => {
  const { displayName, language } = await body(req, request);
  if (displayName) await user(caller.uid).update({ displayName });
  if (language) await chooseLanguage(caller.uid, language);
  return profile(caller);
});
