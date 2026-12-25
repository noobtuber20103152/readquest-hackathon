import { z } from "zod";
import { body, route } from "@/lib/http";
import { submitMove } from "@/lib/services/play";

export const maxDuration = 60;
export const POST = route<{ id: string }>(async ({ req, params, caller }) => {
  const { sessionId, move } = await body(req, z.object({ sessionId: z.string(), move: z.unknown() }));
  return submitMove(caller.uid, params.id, sessionId, move);
});
