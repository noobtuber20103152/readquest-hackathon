import { z } from "zod";
import { body, route } from "@/lib/http";
import { completeGame } from "@/lib/services/play";

export const POST = route<{ id: string }>(async ({ req, params, caller }) => completeGame(caller, params.id, (await body(req, z.object({ sessionId: z.string() }))).sessionId));
