import { z } from "zod";
import { body, route } from "@/lib/http";
import { findParagraph } from "@/lib/services/reading";

const words = z.string().max(1000).optional();
const request = z.object({ passage: words, prompt: words, answer: words });
/** Finds the paragraph that a search result or a game's question comes from. */
export const POST = route<{ id: string }>(async ({ req, params, caller }) => findParagraph(caller.uid, params.id, await body(req, request)));
