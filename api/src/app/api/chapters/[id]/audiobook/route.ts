import { z } from "zod";
import { body, route } from "@/lib/http";
import { LANGUAGES } from "@/lib/languages";
import { audiobookLanguages, requestAudiobook } from "@/lib/services/audiobooks";

export const maxDuration = 300;
export const GET = route<{ id: string }>(({ params, caller }) => audiobookLanguages(caller.uid, params.id));
const request = z.object({ language: z.enum(LANGUAGES.map((l) => l.code)).optional() });
export const POST = route<{ id: string }>(async ({ req, params, caller }) => requestAudiobook(caller, params.id, (await body(req, request)).language));
