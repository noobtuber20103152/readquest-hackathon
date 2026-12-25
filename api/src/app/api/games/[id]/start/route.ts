import { z } from "zod";
import { body, route } from "@/lib/http";
import { startGame } from "@/lib/services/play";

export const POST = route<{ id: string }>(async ({ req, params, caller }) =>
  startGame(caller.uid, params.id, (await body(req, z.object({ restart: z.boolean().default(false) }))).restart));
