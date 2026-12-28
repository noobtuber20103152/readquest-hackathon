import { z } from "zod";
import { body, route } from "@/lib/http";
import { user } from "@/lib/paths";
import { profile } from "@/lib/services/dashboard";

const request = z.object({ displayName: z.string().trim().min(1).max(60).optional() });
export const GET = route(({ caller }) => profile(caller));
export const PATCH = route(async ({ req, caller }) => {
  const { displayName } = await body(req, request);
  if (displayName) await user(caller.uid).update({ displayName });
  return profile(caller);
});
