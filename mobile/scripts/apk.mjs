// `npm run apk -- https://your-api.vercel.app`: checks the live API, saves its address for the build, and makes an installable APK.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

const root = path.resolve(import.meta.dirname, "..");
const easFile = path.join(root, "eas.json");
const eas = JSON.parse(readFileSync(easFile, "utf8"));
const stop = (message) => {
  console.log(`\n${message}`);
  process.exit(1);
};

const given = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? eas.build.preview.env.EXPO_PUBLIC_API_URL;
if (!given) stop("Add your API address, for example:\n  npm run apk -- https://readquest.vercel.app");
let url;
try {
  url = new URL(/^https?:\/\//.test(given) ? given : `https://${given}`).origin;
} catch {
  stop(`"${given}" isn't a web address.`);
}
if (!url.startsWith("https://")) stop("The address must start with https://. Android blocks plain http in installed apps.");

console.log(`Checking ${url}`);
const health = await fetch(`${url}/api/health`).then((r) => r.json()).catch(() => null);
if (health?.service !== "readquest-api") stop("The ReadQuest API didn't answer there. Use the short address under Domains in Vercel, without /api on the end.");
// A made-up token should be turned away. A settings problem shows up here instead.
const probe = await fetch(`${url}/api/users/me`, { headers: { Authorization: "Bearer check" } });
const answer = await probe.json().catch(() => null);
if (probe.status !== 401) stop(`The API is running but its settings have a problem: ${answer?.error?.message ?? `HTTP ${probe.status}`}\nCheck Environment Variables in Vercel, then deploy again.`);
console.log("The API is running and has its settings.");

// Only public settings go into the app. Files like .env are not sent to the build.
const saved = parseEnv(readFileSync(path.join(root, ".env"), "utf8"));
const env = Object.fromEntries(Object.entries(saved).filter(([k, v]) => k.startsWith("EXPO_PUBLIC_") && k !== "EXPO_PUBLIC_AUTH_EMULATOR_HOST" && v));
if (!env.EXPO_PUBLIC_FIREBASE_API_KEY || !env.EXPO_PUBLIC_FIREBASE_PROJECT_ID) stop("The Firebase settings are missing from mobile/.env.");
if (env.EXPO_PUBLIC_FIREBASE_PROJECT_ID.startsWith("demo-")) stop("mobile/.env still has the sample settings. Fill in your real Firebase web settings first.");
env.EXPO_PUBLIC_API_URL = url;
for (const profile of ["preview", "production"]) eas.build[profile].env = env;
writeFileSync(easFile, `${JSON.stringify(eas, null, 2)}\n`);
if (process.argv.includes("--check")) stop("Settings saved. Nothing was built.");

const run = (...args) => spawnSync("npx", ["--yes", "eas-cli@latest", ...args], { cwd: root, stdio: "inherit" }).status === 0;
const quiet = (...args) => spawnSync("npx", ["--yes", "eas-cli@latest", ...args], { cwd: root, stdio: "ignore" }).status === 0;
if (!quiet("whoami")) {
  console.log("\nSign in to Expo. If you have no account, make a free one at https://expo.dev/signup");
  if (!run("login")) stop("Sign-in didn't finish. Run the same command again.");
}
const app = JSON.parse(readFileSync(path.join(root, "app.json"), "utf8"));
if (!app.expo.extra?.eas?.projectId && !run("init")) stop("The Expo project wasn't created. Run the same command again.");
if (!run("build", "--platform", "android", "--profile", "preview")) stop("The build didn't finish. Open the build link above to see why.");
console.log("\nTo offer this build on the website, run: npm run release");
