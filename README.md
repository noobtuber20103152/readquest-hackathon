# ReadQuest

Upload a book, and every chapter becomes eleven games, an audiobook and a stop on an adventure map.

## Getting started in the app

Every new account starts with a short sample book, so there is something to read and play before the first upload. A book opens as soon as its first chapter is ready.

Read a chapter, then win five of its games to open the next one. The other games are optional and earn stars. If a chapter has fewer than five games, winning all of them is enough.

## Voice games

Concept Rap, Antakshari and Spot the Lie. Sarvam 105B writes them, Bulbul performs them and Saaras listens to spoken answers.

## Reading and listening

Settings changes the language of the app's own buttons. Books are separate: each opens in its own language until you change it on one of its chapters.

Read or hear any chapter in English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil or Telugu, whatever language the book is in. Sarvam Translate writes the translation and Bulbul reads it aloud. Reading starts as soon as the first paragraphs are ready.

- Read opens where you stopped, and shows how much of the chapter is read.
- Listen marks the paragraph being spoken. Tap a paragraph to hear it from there.
- A search result opens the exact paragraph. So does a question you got wrong.
- Dark mode follows the phone, or you can choose it in Settings.

## Revising

Home offers "Revise in 2 minutes" when there are ideas you have got wrong more often than right. It asks about those and costs no AI calls.

## Playing in your language

Choose a language on a chapter's screen, and all of that book's text, audio, games, summaries and key ideas change to it. The same 11 languages work here. Word games use whole Indian letters, such as ক্ষ, with their own keys. A game won in any language counts toward the chapter.

## Adding books

- **Several at once:** choose up to 10 PDF, Word or text files together. Two are made at a time and the rest wait their turn.
- **Photos of pages:** take or choose up to 20 photos. Sarvam reads them, and scanned PDFs work the same way.
- **Progress:** the book's screen shows how much of each chapter is ready while its games are being made.

| Folder | What it is |
|---|---|
| `api/` | The website and the Next.js API: sign-in checks, document processing, AI, game rules, XP, audio |
| `mobile/` | Expo app for iOS and Android. It gets everything from the API and holds no secrets |
| `firebase/` | Firestore and Storage security rules |
| `docs/` | [API reference](docs/API.md) and [data model](docs/DATA_MODEL.md) |

You need Node 22 or newer.

## Try it without any accounts

The real app and API, with stand-ins for Firestore, Sarvam and Upstash. The stand-in AI only knows one book, `api/test/sample-book.txt`, and its audio is silent.

```bash
cd api && npm install && cd ../mobile && npm install && cd ..

# Terminal 1: sign-in
npx firebase-tools emulators:start --only auth --project demo-readquest
# Terminal 2: API
cd api && npm run dev:sample
# Terminal 3: app, in the browser
cd mobile && cp .env.sample .env && npx expo start --web
```

Create any account, then add `api/test/sample-book.txt`.

## Set it up for real

**1. Firebase** ([console](https://console.firebase.google.com))
- Create a project. Under Authentication, turn on Email/Password (and Google if you want it).
- Create a Firestore database in production mode.
- Project settings > Service accounts > Generate new private key, for `api/.env.local`.
- Project settings > Your apps > add a Web app, for `mobile/.env`.
- Publish the rules: `npx firebase-tools deploy --only firestore --project <project-id>` (add `,storage` if you use Firebase Storage)

**File storage** (books, chapter text and audio), set with `STORAGE_DRIVER`:
- `disk`: files stay in `api/.data`. For local development only.
- `s3`: Backblaze B2, Cloudflare R2 or Amazon S3. For Backblaze, create a **private** bucket with the lifecycle setting "Keep only the last version of the file", then an application key for that bucket with Read and Write access, and fill in the `S3_` lines.
- `firebase`: Firebase Storage, which needs the Blaze plan.

**2. Sarvam**: create an API key. It covers the AI model (`sarvam-105b`), the voice (Bulbul) and spoken answers (Saaras). To use another model, fill in `LLM_*`.

**3. Upstash Vector**: create an index with the hosted model `openai/text-embedding-3-small`, then copy its REST URL and token.

**4. Run it**

```bash
cd api && npm install && cp .env.example .env.local     # fill it in
npm run check                                           # tests every service
npm run dev                                             # http://localhost:3000

cd mobile && npm install && cp .env.example .env        # fill it in
npx expo start
```

Scan the code with a phone on the same Wi-Fi. The app finds the API on your computer by itself.

**Google sign-in** uses native code, so it needs a development build instead of Expo Go:
1. In Firebase, add an iOS and an Android app with the ID `com.readquest.app`, and download `GoogleService-Info.plist` and `google-services.json`.
2. Fill in the Google lines in `mobile/.env`, and add the `@react-native-google-signin/google-signin` plugin to `mobile/app.json` with `iosUrlScheme` set to `REVERSED_CLIENT_ID` from the plist.
3. Run `npx expo run:ios` or `npx expo run:android`.

**Notifications** also need a new build, because Expo Go on Android can't receive them. The daily reminder is set on the phone and needs no setup. For "your book is ready":
1. In Firebase, add an Android app with the ID `com.readquest.app`, download `google-services.json` and put it in `mobile/`. The build picks it up by itself. It holds no secrets.
2. In Firebase, under Project settings, Service accounts, generate a private key. Run `npx eas-cli credentials` in `mobile`, choose Android, then Google Service Account, and upload it for Push Notifications (FCM V1). Keep this file out of Git.
3. Build a new APK.

Without these steps the app works the same, just without that message. Push messages on an iPhone need a paid Apple developer account.

## Check it

```bash
cd api && npm run typecheck && npm run lint && npm test    # rules, puzzles, extraction, and a full upload-to-XP run
cd mobile && npm run typecheck && npm run lint
```

## Deploy

- **API**: run `npm run cloud:env` in `api` to collect your settings in `.env.vercel`. In Vercel, import the GitHub repository, set the root directory to `api`, import that file under Environment Variables, and deploy. Then delete the file. Long books are processed in short runs, and each run starts the next. The daily scheduled run picks up anything that was interrupted. A normal Node server works too: run `npm run build && npm start`.
- **App**: in `mobile`, run `npm run apk -- https://your-api.vercel.app`. It checks the API, saves the address in `eas.json` and builds an installable Android APK with Expo's build service. For the stores, use `npx eas-cli build --profile production`.
- **Website**: the API's own address shows a page about the app with a download button. After building an APK, run `npm run release` in `mobile`. It points the button at the newest finished build. Commit `api/src/lib/release.json` and push to put it live. The button's address, `/download`, stays the same for every build.
- **In the browser**: `/try` on the website shows the app in a phone frame, with the demo account filled in. The app itself is served at `/app` from `api/public/app`. After changing anything in `mobile`, run `npm run web:release` there, then commit that folder and push. Uploads in the browser go through the API, so on Vercel a file can be up to 4 MB. For Google sign-in in the browser, add your website's address under Authentication > Settings > Authorized domains in Firebase.

## How it works

- **Processing** runs as a background job: extract, find chapters, generate, index. Each step is saved, so a retry continues where it stopped. The app only polls for status.
- **Scans and photos**: a PDF with hardly any selectable text is treated as a scan and read by Sarvam's Parse API, 20 pages at a time. Photos of pages are put into one PDF in the app, so they take the same path. PDFs with normal text never use Parse, which costs money for each page. `MAX_SCANNED_PAGES` and `SCANNED_PAGES_PER_DAY` set the limits.
- **Grounding**: every AI item must quote the chapter word for word, and the API checks that the quote is really there. Items that fail are dropped and asked for again. A second AI pass then removes questions with more than one right answer.
- **Puzzles** are built and verified in code from that checked material, so replays are new puzzles with no AI cost.
- **Answers stay on the server.** The app sends moves and gets back what it may see. XP is worked out from the saved game, once.

### The audio games

- **Concept Rap**: the voice raps four couplets and stops before each last word. Tap it or say it.
- **Antakshari**: riddles, lines to finish and "what comes next", answered out loud or by typing. A streak speeds up the beat.
- **Spot the Lie**: a story from the chapter with three lies in it. Buzz when one goes by.

Sarvam 105B writes the material while a book is processed. If that fails, the book still finishes without those games. Each line is recorded the first time it's played, then reused. Lines start on the beat, and the words are always on screen, so the games also work with the sound off. The loops and effects are made by `mobile/scripts/make-sounds.py`, so they need no licence. Spoken answers are sent to Sarvam to be written down, and ReadQuest never stores the recordings.

Chapters processed before these games existed show an "Add them" button.

### Choices the PRD left open

- A game has to be **won** to count toward the chapter. Five different wins finish it. Change `WINS_TO_FINISH` in `api/src/lib/services/progress.ts` for another number. After a loss, the next try is a new puzzle.
- Millionaire allows two wrong answers and ends on the third. Change `MAX_WRONG` in `api/src/lib/games/engines.ts` for sudden death.
- When a chapter has no real sequence, Order It asks for the order in which the chapter presents its ideas, and nothing is invented.
- If a chapter can't support a game, that game is marked unavailable. A chapter with fewer than five games needs a win in each.

### Not included yet

EPUB files, opening files from other apps' share sheets, and the PRD's "Future features" list.
