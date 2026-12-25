import { z } from "zod";
import { body, route } from "@/lib/http";
import { savePosition } from "@/lib/services/audiobooks";

export const PUT = route<{ id: string }>(async ({ req, params, caller }) => savePosition(caller.uid, params.id, (await body(req, z.object({ position: z.number().min(0) }))).position));
