import { z } from "zod";
import { body, route } from "@/lib/http";
import { recordActivity } from "@/lib/services/dashboard";

const input = z.object({ kind: z.enum(["read", "listen"]), seconds: z.number().int().min(5).max(1800) });
export const POST = route<{ id: string }>(async ({ req, params, caller }) => {
  const { kind, seconds } = await body(req, input);
  return recordActivity(caller, params.id, kind, seconds);
});
