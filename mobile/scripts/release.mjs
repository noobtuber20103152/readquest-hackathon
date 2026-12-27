// `npm run release`: puts the newest finished Android build behind the website's download button.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const stop = (message) => {
  console.log(`\n${message}`);
  process.exit(1);
};

console.log("Looking for the newest finished build");
const list = ["build:list", "--platform", "android", "--status", "finished", "--build-profile", "preview", "--limit", "1", "--json", "--non-interactive"];
const { status, stdout } = spawnSync("npx", ["--yes", "eas-cli@latest", ...list], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
if (status !== 0) stop("Expo didn't answer. If you aren't signed in, run: npx eas-cli login");
const [build] = JSON.parse(stdout.slice(stdout.indexOf("[")));
const url = build?.artifacts?.applicationArchiveUrl ?? build?.artifacts?.buildUrl;
if (!url) stop("There's no finished APK yet. Run `npm run apk` first and wait for it to finish.");

// Ask for the file the way a visitor would, without signing in.
const file = await fetch(url, { method: "HEAD" }).catch(() => null);
if (!file?.ok) stop(`Visitors can't download that build (${file ? `HTTP ${file.status}` : "no answer"}). Build a new one with \`npm run apk\`, then run this again.`);

const release = { url, version: build.appVersion ?? "", size: Number(file.headers.get("content-length")) || null, builtAt: build.completedAt ?? build.createdAt, expiresAt: build.expirationDate ?? null };
writeFileSync(path.resolve(root, "../api/src/lib/release.json"), `${JSON.stringify(release, null, 2)}\n`);
const day = (date) => new Date(date).toLocaleString("en-IN", { dateStyle: "long", timeStyle: "short" });
console.log(`\nThe website will offer the build from ${day(release.builtAt)}${release.size ? `, ${Math.round(release.size / 1_000_000)} MB` : ""}.`);
if (release.expiresAt) console.log(`Expo deletes this file on ${day(release.expiresAt)}. Build and release again before then.`);
console.log("\nTo put it live, run this in the project's main folder:\n  git add api/src/lib/release.json && git commit -m \"Update the app download\" && git push");
