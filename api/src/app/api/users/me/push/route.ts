import { z } from "zod";
import { body, route } from "@/lib/http";
import { forgetDevice, PUSH_TOKEN, registerDevice } from "@/lib/services/notifications";

const request = z.object({ token: z.string().regex(PUSH_TOKEN) });
/** Lets this phone hear when a book is ready. */
export const POST = route(async ({ req, caller }) => registerDevice(caller.uid, (await body(req, request)).token));
export const DELETE = route(async ({ req, caller }) => forgetDevice(caller.uid, (await body(req, request)).token));
