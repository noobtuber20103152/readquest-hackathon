import { startStack } from "./stack";

/**
 * `npm run dev:sample`: the real API with stand-ins for Firestore, Sarvam and Upstash, so the app can be tried without any accounts.
 * The stand-in AI only knows test/sample-book.txt. Data is gone when this stops.
 */
startStack({ api: 3000, env: { FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099", WEB_ORIGIN: process.env.WEB_ORIGIN ?? "http://localhost:8081", UPLOADS_PER_DAY: "50" } })
  .then(() => console.log("ReadQuest sample API is ready on port 3000. Upload test/sample-book.txt in the app."));
