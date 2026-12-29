// `npm run web:release`: builds the app for browsers into api/public/app, where the website serves it at /app.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, cpSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const target = path.resolve(root, "../api/public/app");
const stop = (message) => {
  console.log(`\n${message}`);
  process.exit(1);
};

// The same public settings as the Android build. The API's address isn't needed, because the app is served from it.
const settings = JSON.parse(readFileSync(path.join(root, "eas.json"), "utf8")).build.preview.env ?? {};
if (!settings.EXPO_PUBLIC_FIREBASE_API_KEY) stop("eas.json has no Firebase settings yet. Run `npm run apk -- --check` first.");
const out = path.join(mkdtempSync(path.join(tmpdir(), "readquest-web-")), "app");
const env = { ...process.env, EXPO_PUBLIC_AUTH_EMULATOR_HOST: "", ...settings, WEB_BASE_URL: "/app" };
if (spawnSync("npx", ["expo", "export", "--platform", "web", "--clear", "--output-dir", out], { cwd: root, env, stdio: "inherit" }).status !== 0) stop("The web build didn't finish. Nothing was changed.");

// Git and Vercel skip every folder called node_modules, and the fonts are exported into one.
renameSync(path.join(out, "assets/node_modules"), path.join(out, "assets/modules"));
const scripts = readdirSync(out, { recursive: true }).filter((f) => /\.(js|html|css)$/.test(f)).map((f) => path.join(out, f));
for (const file of scripts) {
  const text = readFileSync(file, "utf8");
  if (text.includes("/assets/node_modules/")) writeFileSync(file, text.replaceAll("/assets/node_modules/", "/assets/modules/"));
}
rmSync(target, { recursive: true, force: true });
cpSync(out, target, { recursive: true });
rmSync(path.dirname(out), { recursive: true, force: true });
console.log("\nThe browser version is in api/public/app. To put it live, run this in the project's main folder:\n  git add api/public/app && git commit -m \"Update the browser version\" && git push");
