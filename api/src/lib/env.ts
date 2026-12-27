import { z } from "zod";
import { ApiError } from "./errors";

const optional = z.preprocess((v) => (v === "" ? undefined : v), z.string().optional());
const int = (def: number) => z.preprocess((v) => (v === "" || v === undefined ? def : v), z.coerce.number().int().positive());

const schema = z.object({
  FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_CLIENT_EMAIL: optional,
  FIREBASE_PRIVATE_KEY: optional,
  FIREBASE_STORAGE_BUCKET: optional,
  STORAGE_DRIVER: z.preprocess((v) => v || "firebase", z.enum(["firebase", "s3", "disk"])),
  S3_ENDPOINT: optional,
  S3_REGION: optional,
  S3_BUCKET: optional,
  S3_ACCESS_KEY_ID: optional,
  S3_SECRET_ACCESS_KEY: optional,
  SARVAM_API_KEY: optional,
  SARVAM_BASE_URL: z.preprocess((v) => v || "https://api.sarvam.ai", z.url()),
  SARVAM_TTS_MODEL: z.preprocess((v) => v || "bulbul:v3", z.string()),
  SARVAM_TTS_SPEAKER: z.preprocess((v) => v || "shubh", z.string()),
  SARVAM_STT_MODEL: z.preprocess((v) => v || "saaras:v4", z.string()),
  LLM_BASE_URL: optional,
  LLM_API_KEY: optional,
  LLM_MODEL: optional,
  LLM_REASONING_EFFORT: optional,
  EMBEDDING_BASE_URL: optional,
  EMBEDDING_API_KEY: optional,
  EMBEDDING_MODEL: optional,
  UPSTASH_VECTOR_REST_URL: optional,
  UPSTASH_VECTOR_REST_TOKEN: optional,
  CRON_SECRET: optional,
  // Vercel provides its own address, so this only needs setting on other serverless hosts.
  PUBLIC_API_URL: z.preprocess((v) => v || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined), z.url().optional()),
  JOB_BUDGET_MS: int(120_000),
  MAX_UPLOAD_MB: int(25),
  MAX_CHAPTERS: int(60),
  UPLOADS_PER_DAY: int(20),
  AUDIOBOOKS_PER_DAY: int(40),
  // A chapter's games rewritten in one more language count as one.
  GAME_TRANSLATIONS_PER_DAY: int(40),
  // The same for a chapter's text.
  TEXT_TRANSLATIONS_PER_DAY: int(40),
  // Scanned pages are read by Sarvam, which charges for each one.
  MAX_SCANNED_PAGES: int(60),
  SCANNED_PAGES_PER_DAY: int(200),
  REQUESTS_PER_MINUTE: int(240),
  // Each is one short Sarvam request. Lines already recorded are reused and cost nothing.
  GAME_LINES_PER_DAY: int(400),
  SPOKEN_ANSWERS_PER_DAY: int(300),
});

export type Env = z.infer<typeof schema>;
let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new ApiError(500, "server_not_configured", `Server settings are missing or invalid: ${names}. See api/.env.example.`);
  }
  if (parsed.data.STORAGE_DRIVER === "disk" && process.env.NODE_ENV === "production") {
    throw new ApiError(500, "server_not_configured", "STORAGE_DRIVER=disk is only for local development.");
  }
  return (cached = parsed.data);
}

export function requireSetting(name: keyof Env): string {
  const value = env()[name];
  if (!value) throw new ApiError(500, "server_not_configured", `${name} is not set on the server.`);
  return String(value);
}
