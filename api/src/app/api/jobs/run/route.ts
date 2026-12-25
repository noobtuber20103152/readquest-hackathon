import { timingSafeEqual } from "node:crypto";
import { after, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import { errorResponse } from "@/lib/http";
import { runPendingJobs } from "@/lib/services/jobs";

export const maxDuration = 300;

/** Runs waiting jobs and recovers interrupted ones. Called by a scheduler or by a job that ran out of time. */
async function run(req: NextRequest) {
  try {
    const secret = env().CRON_SECRET;
    const given = Buffer.from(req.headers.get("authorization") ?? "");
    const expected = Buffer.from(`Bearer ${secret}`);
    if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) throw new ApiError(401, "unauthenticated", "Not allowed.");
    after(() => runPendingJobs().catch((e) => console.error("Pending jobs failed:", e instanceof Error ? e.message : "unknown")));
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
export const GET = run;
export const POST = run;
