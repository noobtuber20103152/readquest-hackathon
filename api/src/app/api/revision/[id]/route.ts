import { z } from "zod";
import { body, route } from "@/lib/http";
import { answerRevision } from "@/lib/services/revision";

const request = z.object({ index: z.number().int().min(0), option: z.number().int().min(0).max(3) });
export const POST = route<{ id: string }>(async ({ req, params, caller }) => {
  const { index, option } = await body(req, request);
  return answerRevision(caller, params.id, index, option);
});
