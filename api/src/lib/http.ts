import type { NextRequest } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import type { z } from "zod";
import { db } from "./firebase";
import { ApiError } from "./errors";
import { user } from "./paths";
import { env } from "./env";
import { verifyIdToken } from "./tokens";

export interface Caller {
  uid: string;
  timezone: string;
}
type Handler<P> = (args: { req: NextRequest; params: P; caller: Caller }) => Promise<unknown>;

const known = new Set<string>();
const buckets = new Map<string, { count: number; resetAt: number }>();

/** Per-instance burst guard. Costly operations also use `spendDailyQuota`, which is shared. */
function throttle(uid: string) {
  const now = Date.now();
  const b = buckets.get(uid);
  if (!b || b.resetAt < now) {
    if (buckets.size > 5000) buckets.clear();
    buckets.set(uid, { count: 1, resetAt: now + 60_000 });
  } else if (++b.count > env().REQUESTS_PER_MINUTE) {
    throw new ApiError(429, "rate_limited", "Too many requests. Wait a minute and try again.");
  }
}

function timezoneOf(req: NextRequest) {
  const tz = req.headers.get("x-timezone") ?? "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

async function authenticate(req: NextRequest): Promise<Caller> {
  const token = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new ApiError(401, "unauthenticated", "Sign in to continue.");
  const claims = await verifyIdToken(token, env().FIREBASE_PROJECT_ID);
  throttle(claims.uid);
  if (!known.has(claims.uid)) {
    const now = Timestamp.now();
    await user(claims.uid)
      .create({
        uid: claims.uid,
        displayName: claims.name ?? claims.email?.split("@")[0] ?? "Reader",
        email: claims.email ?? null,
        photoURL: claims.picture ?? null,
        totalXP: 0,
        currentLevel: 1,
        readingStreak: 0,
        language: null,
        sampleBook: "wanted",
        lastActiveDay: null,
        stats: {},
        createdAt: now,
        updatedAt: now,
      })
      .catch((e: { code?: number }) => {
        if (e.code !== 6) throw e; // 6 = already exists
      });
    known.add(claims.uid);
  }
  return { uid: claims.uid, timezone: timezoneOf(req) };
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status });
  }
  // Log the kind of failure, never request bodies or document text.
  console.error("Unhandled API error:", error instanceof Error ? `${error.name}: ${error.message.slice(0, 300)}` : "unknown");
  return Response.json({ error: { code: "internal", message: "Something went wrong on our side. Try again." } }, { status: 500 });
}

/** Wraps a route: verifies the Firebase ID token, resolves params and formats errors. */
export function route<P = Record<string, never>>(handler: Handler<P>) {
  return async (req: NextRequest, ctx: { params: Promise<P> }) => {
    try {
      const caller = await authenticate(req);
      const result = await handler({ req, params: await ctx.params, caller });
      return result instanceof Response ? result : Response.json(serialize(result) ?? {});
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export async function body<S extends z.ZodType>(req: NextRequest, schema: S): Promise<z.infer<S>> {
  const text = await req.text();
  if (text.length > 200_000) throw new ApiError(413, "too_large", "That request is too large.");
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(400, "invalid_json", "The request body is not valid JSON.");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ApiError(400, "invalid_request", `${issue.path.join(".") || "Request"}: ${issue.message}`);
  }
  return parsed.data;
}

function serialize(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(serialize);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, serialize(v)]));
  return value;
}

export async function spendDailyQuota(uid: string, kind: string, limit: number, amount = 1) {
  const day = new Date().toISOString().slice(0, 10);
  const ref = user(uid).collection("quotas").doc(`${kind}-${day}`);
  await db().runTransaction(async (tx) => {
    const used = ((await tx.get(ref)).data()?.used as number | undefined) ?? 0;
    if (used + amount > limit) throw new ApiError(429, "daily_limit", `You've reached today's limit of ${limit}. Try again tomorrow.`);
    tx.set(ref, { used: used + amount, day });
  });
}

/** True for the app running in a browser: on this website, or from Expo during development. Phones send no origin. */
export const fromBrowser = (req: NextRequest) => {
  const origin = req.headers.get("origin");
  return !!origin && (origin === process.env.WEB_ORIGIN || origin.replace(/^https?:\/\//, "") === req.headers.get("host"));
};

export const dayIn = (timezone: string, date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(date);

/** Sends an MP3. Players ask for byte ranges, so those are supported. */
export function audioResponse(req: NextRequest, data: Buffer): Response {
  const headers: Record<string, string> = { "Content-Type": "audio/mpeg", "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600" };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!range || (!range[1] && !range[2])) return new Response(new Uint8Array(data), { headers });
  const start = range[1] ? Number(range[1]) : Math.max(0, data.length - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${data.length}` } });
  return new Response(new Uint8Array(data.subarray(start, end + 1)), { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${data.length}` } });
}
