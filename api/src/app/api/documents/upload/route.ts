import { z } from "zod";
import { body, fromBrowser, route } from "@/lib/http";
import { READING_LANGUAGES } from "@/lib/ai/sarvam-reading";
import { createUpload } from "@/lib/services/library";

const input = z.object({ fileName: z.string().trim().min(1).max(200), fileSize: z.number().int().positive(), language: z.enum(READING_LANGUAGES).optional() });
export const POST = route(async ({ req, caller }) => createUpload(caller.uid, await body(req, input), fromBrowser(req)));
