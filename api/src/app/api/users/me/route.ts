import { z } from "zod";
import { body, route } from "@/lib/http";
import { user } from "@/lib/paths";
import { profile } from "@/lib/services/dashboard";

export const GET = route(({ caller }) => profile(caller));
export const PATCH = route(async ({ req, caller }) => {
  await user(caller.uid).update(await body(req, z.object({ displayName: z.string().trim().min(1).max(60) })));
  return profile(caller);
});
