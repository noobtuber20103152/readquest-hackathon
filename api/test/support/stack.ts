import { spawn } from "node:child_process";
import { FirestoreServer, FirestoreStateDocument } from "@firestore-emulator/server";
import { startProviders } from "./providers";

/**
 * This in-memory emulator cannot increment nested fields such as `stats.gamesWon`, which Firestore supports.
 * Its transactions also don't isolate parallel writers, so races still need the official emulator.
 */
interface Field { value: unknown }
type Fields = Record<string, Field>;
const proto = FirestoreStateDocument.prototype as unknown as {
  fields: Fields;
  getField(path: string): Field | undefined;
  set(date: Date, fields: Fields, mask?: string[]): void;
};
proto.getField = function (path) {
  const [head, ...rest] = path.split(".");
  return rest.reduce<Field | undefined>((f, k) => (f?.value as Fields | undefined)?.[k], this.fields[head]);
};
const originalSet = proto.set;
proto.set = function (date, fields, mask) {
  const [key] = Object.keys(fields);
  if (mask || Object.keys(fields).length !== 1 || !key.includes(".")) return originalSet.call(this, date, fields, mask);
  const [root, leaf] = key.split(".");
  const parent = this.fields[root];
  const MapField = parent.constructor as new (value: Fields) => Field;
  originalSet.call(this, date, { [root]: new MapField({ ...(parent.value as Fields), [leaf]: fields[key] }) });
};

/** Starts the real API against an in-memory Firestore and the provider stand-ins. */
export async function startStack({ api = 3401, firestore = 3402, providers = 3403, env = {} as Record<string, string> } = {}) {
  const store = new FirestoreServer();
  await store.start(firestore);
  const services = await startProviders(providers);
  const vars = {
    FIREBASE_PROJECT_ID: "demo-readquest", FIRESTORE_EMULATOR_HOST: `127.0.0.1:${firestore}`, FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${providers}`, STORAGE_DRIVER: process.env.TEST_STORAGE_DRIVER ?? "disk", WEB_ORIGIN: "http://localhost:8081",
    SARVAM_API_KEY: "test", SARVAM_BASE_URL: `http://127.0.0.1:${providers}`, UPSTASH_VECTOR_REST_URL: `http://127.0.0.1:${providers}`, UPSTASH_VECTOR_REST_TOKEN: "test",
    LLM_BASE_URL: "", EMBEDDING_MODEL: "", CRON_SECRET: "cron-test", PUBLIC_API_URL: "", UPLOADS_PER_DAY: "6", REQUESTS_PER_MINUTE: "5000", ...env,
  };
  Object.assign(process.env, vars);
  // Vercel does not allow require() of ES modules, so load everything the same way here.
  const strict = "--no-experimental-require-module";
  const NODE_OPTIONS = process.allowedNodeEnvironmentFlags.has(strict) ? `${process.env.NODE_OPTIONS ?? ""} ${strict}`.trim() : process.env.NODE_OPTIONS;
  const next = spawn("npx", ["next", "dev", "-p", String(api)], { env: { ...process.env, ...vars, NODE_ENV: "development", NODE_OPTIONS }, stdio: "pipe", detached: true });
  let log = "";
  next.stdout.on("data", (d) => (log += d));
  next.stderr.on("data", (d) => (log += d));
  const base = `http://127.0.0.1:${api}`;
  for (let i = 0; ; i++) {
    if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) break;
    if (i > 120) throw new Error(`The API did not start:\n${log}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  return {
    base, services, log: () => log,
    async stop() {
      process.kill(-next.pid!, "SIGTERM");
      services.close();
      store.stop();
    },
  };
}

/** An unsigned token, accepted only in development with the Auth emulator configured. */
export function emulatorToken(uid: string, expiresIn = 3600) {
  const now = Math.floor(Date.now() / 1000);
  const part = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${part({ alg: "none", typ: "JWT" })}.${part({
    iss: "https://securetoken.google.com/demo-readquest", aud: "demo-readquest", sub: uid, user_id: uid, auth_time: now, iat: now, exp: now + expiresIn,
    email: `${uid}@example.com`, name: uid, firebase: { identities: {}, sign_in_provider: "password" },
  })}.`;
}
