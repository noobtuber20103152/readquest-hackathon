import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";

/** `npm run check`: tries each service with the saved settings. Never prints a key. */
loadEnvConfig(path.resolve(import.meta.dirname, ".."), true, { info: () => {}, error: console.error });

// Google libraries can reject twice for one failure; the first is already reported below.
process.on("unhandledRejection", () => {});

let failed = 0;
async function check(name: string, run: () => Promise<unknown>, help: string | ((message: string) => string), seconds = 60) {
  const log = console.error;
  let detail = "";
  console.error = (...a: unknown[]) => (detail += ` ${a.join(" ")}`);
  try {
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([run(), new Promise((_, no) => (timer = setTimeout(() => no(new Error(`No reply after ${seconds} seconds`)), seconds * 1000)))]);
    clearTimeout(timer);
    console.log(`OK      ${name}`);
  } catch (e) {
    failed++;
    const message = `${e instanceof Error ? e.message : String(e)}${detail}`;
    console.log(`FAILED  ${name}\n        ${typeof help === "string" ? help : help(message)}\n        Details: ${message.replace(/\s+/g, " ").slice(0, 260)}`);
  } finally {
    console.error = log;
  }
}

async function main() {
  const { env } = await import("../src/lib/env");
  const keyFile = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (keyFile && !existsSync(keyFile)) console.log("FAILED  Firebase key file\n        GOOGLE_APPLICATION_CREDENTIALS in .env.local points to a file that isn't there.");

  await check("Firestore database", async () => {
    const { db } = await import("../src/lib/firebase");
    await db().collection("jobs").limit(1).get();
  }, (m) => (/NOT_FOUND|disabled|has not been used/i.test(m) ? "Create it: Firebase console > Firestore Database > Create database." : "Check the Firebase key file and project ID."));

  const driver = env().STORAGE_DRIVER;
  if (driver === "disk") console.log("SKIPPED File storage (files are kept on this computer)");
  else {
    await check(driver === "s3" ? "File storage (S3 / Backblaze)" : "Firebase Storage", async () => {
      const { storage } = await import("../src/lib/storage");
      const folder = `setup-check/${Date.now()}/`;
      const files = storage();
      try {
        await files.save(`${folder}saved.txt`, "hello", "text/plain");
        if ((await files.read(`${folder}saved.txt`)).toString() !== "hello") throw new Error("The saved file came back different");
        // The same steps the phone app takes: a direct upload, then a direct download.
        const upload = await files.uploadUrl(`${folder}sent.txt`, "text/plain", 5);
        if (!upload) throw new Error("No upload link");
        const sent = await fetch(upload.url, { method: "PUT", headers: upload.headers, body: "hello" });
        if (!sent.ok) throw new Error(`Direct upload refused (${sent.status}): ${(await sent.text()).slice(0, 160)}`);
        if ((await files.size(`${folder}sent.txt`)) !== 5) throw new Error("The uploaded file has the wrong size");
        const read = await fetch((await files.readUrl(`${folder}sent.txt`))!);
        if ((await read.text()) !== "hello") throw new Error(`Direct download refused (${read.status})`);
      } finally {
        await files.deletePrefix(folder);
      }
      if ((await files.size(`${folder}saved.txt`)) !== null) throw new Error("Test files could not be deleted");
    }, driver === "s3"
      ? (m) =>
          /not set on the server/.test(m) ? "Fill in the S3_ lines in .env.local."
          : /ENOTFOUND|getaddrinfo/i.test(m) ? "Check S3_ENDPOINT. It looks like s3.us-east-005.backblazeb2.com, without the bucket name."
          : /NoSuchBucket/i.test(m) ? "Check S3_BUCKET. It must match the bucket name exactly."
          : "Check the key ID and key, and that the key has Read and Write access to this bucket. Backblaze's master key does not work here."
      : "Turn it on: Firebase console > Storage > Get started (needs the Blaze plan). Or set STORAGE_DRIVER=disk for now.");
  }

  await check("Email and password sign-in", async () => {
    const mobile = readFileSync(path.resolve(import.meta.dirname, "../../mobile/.env"), "utf8");
    const key = /^EXPO_PUBLIC_FIREBASE_API_KEY=["']?([^"'\s]+)/m.exec(mobile)?.[1];
    if (!key) throw new Error("EXPO_PUBLIC_FIREBASE_API_KEY is empty in mobile/.env");
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "setup-check@example.com", password: "not-a-real-account", returnSecureToken: false }),
    });
    const code = String(((await res.json()) as { error?: { message?: string } }).error?.message ?? "");
    // An unknown account is the expected answer when sign-in is switched on.
    if (!/^(INVALID_LOGIN_CREDENTIALS|EMAIL_NOT_FOUND|INVALID_PASSWORD)/.test(code)) throw new Error(code || `HTTP ${res.status}`);
  }, "Turn it on: Firebase console > Authentication > Sign-in method > Email/Password.");

  await check("Upstash Vector", async () => {
    const { searchChunks } = await import("../src/lib/vectors");
    await searchChunks("setup-check", "hello", { topK: 1 });
  }, (m) => (/unauthorized|401/i.test(m) ? "The token doesn't match the URL. Copy both again from the index's page." : "Check the URL and token, and that the index was created with the hosted model openai/text-embedding-3-small."));

  await check("AI model", async () => {
    const { llm } = await import("../src/lib/ai/llm");
    const text = await llm().explain({ question: "What do bees make?", options: ["Honey", "Silk"], passages: ["Bees turn nectar into honey."] });
    if (!text?.trim()) throw new Error("Empty reply");
  }, "Check SARVAM_API_KEY and that the account has credits.");

  await check("Sarvam voice", async () => {
    const { speech } = await import("../src/lib/ai/sarvam-speech");
    const { mp3Duration } = await import("../src/lib/services/audiobooks");
    const seconds = mp3Duration(await speech().generateSpeech("Welcome to ReadQuest.", "en"));
    if (!(seconds > 0.3)) throw new Error("The audio could not be read");
  }, "Check SARVAM_API_KEY and that the account has credits.");

  await check("Games in another language", async () => {
    const { llm } = await import("../src/lib/ai/llm");
    const { localisedItem } = await import("../src/lib/games/localised");
    const term = { word: "HONEY", definition: "The sweet food that bees store", hint: "It fills the wax cells" };
    const reply = await llm().localise("terms", [{ n: 1, ...term }], { name: "Bengali", script: "Bengali" });
    const item = localisedItem("terms", { ...term, quote: "", page: 1 }, (reply.items as unknown[])?.[0], "bn");
    if (!item) throw new Error(`The Bengali came back as "${JSON.stringify(reply).slice(0, 160)}"`);
    console.log(`        "Honey" became "${(item as { word: string }).word}".`);
  }, "Playing in another language needs this. Run it once more first, because the AI's reply varies.");

  await check("Sarvam translation", async () => {
    const { translation } = await import("../src/lib/ai/sarvam-translation");
    const text = await translation().translate("Bees make honey.", "en", "hi");
    if (!/\p{Script=Devanagari}/u.test(text)) throw new Error(`The Hindi came back as "${text.slice(0, 60)}"`);
  }, "Listening in another language needs this. Check SARVAM_API_KEY and the account's credits.");

  await check("Sarvam listening", async () => {
    // Says a word with one Sarvam model and checks that the other one hears it.
    const { listening, speech } = await import("../src/lib/ai/sarvam-speech");
    const { heardAs } = await import("../src/lib/games/voice");
    const recording = await speech().generateSpeech("Honeycomb.", "en", { voice: "host" });
    const heard = await listening().transcribe(recording, "mp3", ["Honeycomb", "Pollen"]);
    if (heardAs(heard, "honeycomb") === null) throw new Error(`Said "honeycomb" but heard "${heard.slice(0, 60)}"`);
  }, "Spoken answers in Concept Rap and Antakshari need this. Check SARVAM_API_KEY, SARVAM_STT_MODEL and the account's credits.");

  await check("Sarvam page reading", async () => {
    const { reading } = await import("../src/lib/ai/sarvam-reading");
    const { PDFDocument } = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    // Copied, because pdf-lib misreads a small file that Node keeps inside a larger shared buffer.
    const photo = await pdf.embedJpg(new Uint8Array(readFileSync(path.join(import.meta.dirname, "sample-page.jpg"))));
    pdf.addPage([photo.width, photo.height]).drawImage(photo);
    const began = Date.now();
    const job = await reading().start(Buffer.from(await pdf.save()), `setup-check-${began}`, "en");
    for (;;) {
      await new Promise((r) => setTimeout(r, 2000));
      const now = await reading().status(job);
      if (now.state === "failed") throw new Error(now.message);
      if (now.state === "done") break;
    }
    const text = (await reading().pages(job)).flatMap((p) => p.blocks.map((b) => b.text)).join(" ");
    if (!/honeycomb/i.test(text)) throw new Error(`The page came back as "${text.slice(0, 80)}"`);
    console.log(`        One page took ${Math.round((Date.now() - began) / 1000)} seconds.`);
  }, "Scanned PDFs and page photos need this. Check SARVAM_API_KEY and the account's credits. Everything else works without it.", 180);

  console.log(failed ? `\n${failed} to fix. Fix those and run this again.` : "\nEverything is ready. Start the API with: npm run dev");
  process.exit(failed ? 1 : 0);
}
main();
