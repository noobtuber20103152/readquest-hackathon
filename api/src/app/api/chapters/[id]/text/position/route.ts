import { z } from "zod";
import { body, route } from "@/lib/http";
import { saveReadingPlace } from "@/lib/services/reading";

const request = z.object({ paragraph: z.number().int().min(0), of: z.number().int().min(1) });
/** Remembers how far the reader has got. */
export const PUT = route<{ id: string }>(async ({ req, params, caller }) => {
  const { paragraph, of } = await body(req, request);
  return saveReadingPlace(caller.uid, params.id, paragraph, of);
});
