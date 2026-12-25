import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";

/** `npm run cloud:env`: collects the settings for Vercel in one file to import there. Prints names only, never values. */
const root = path.resolve(import.meta.dirname, "..");
loadEnvConfig(root, true, { info: () => {}, error: console.error });

const names = [...readFileSync(path.join(root, ".env.example"), "utf8").matchAll(/^([A-Z0-9_]+)=/gm)].map((m) => m[1]);
// These only make sense on this computer, or are worked out by Vercel.
const skip = new Set(["WEB_ORIGIN", "PUBLIC_API_URL", "JOB_BUDGET_MS"]);
const out: Record<string, string> = {};
for (const name of names) if (!skip.has(name) && process.env[name]) out[name] = process.env[name];

const keyFile = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!out.FIREBASE_PRIVATE_KEY && keyFile) {
  const key = JSON.parse(readFileSync(keyFile, "utf8")) as { client_email: string; private_key: string };
  out.FIREBASE_CLIENT_EMAIL = key.client_email;
  out.FIREBASE_PRIVATE_KEY = key.private_key;
}
out.CRON_SECRET ??= randomBytes(32).toString("hex");

const problems = [
  out.STORAGE_DRIVER === "disk" && "STORAGE_DRIVER is \"disk\", which only works on this computer. Use s3 or firebase.",
  ...["FIREBASE_PROJECT_ID", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY", "UPSTASH_VECTOR_REST_URL", "UPSTASH_VECTOR_REST_TOKEN", "SARVAM_API_KEY",
    ...(out.STORAGE_DRIVER === "s3" ? ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] : [])].map((n) => !out[n] && `${n} is empty.`),
].filter(Boolean);
if (problems.length) {
  console.log(`Fix these in .env.local first:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
writeFileSync(path.join(root, ".env.vercel"), Object.entries(out).map(([k, v]) => `${k}="${v.replace(/\r?\n/g, "\\n")}"\n`).join(""), { mode: 0o600 });
console.log(`Saved ${Object.keys(out).length} settings to api/.env.vercel:\n  ${Object.keys(out).join("\n  ")}\n\nImport that file in Vercel, then delete it. It holds your secret keys.`);
