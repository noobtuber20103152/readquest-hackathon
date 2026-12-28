# Firestore data model

Only the API writes. IDs contain their parents: document `d…`, chapter `d…-c001`, game `d…-c001-wordle`. A chapter's progress, queue and audiobook all use the chapter ID. Its audiobook and games in another language add the language: `d…-c001-hi`.

| Path | Holds |
|---|---|
| `users/{uid}` | Name, `totalXP`, `currentLevel`, `readingStreak`, `lastActiveDay`, `achievementIds`, running totals in `stats`, `language` for new books, `pushTokens` of the phones that want notifications, `sampleBook` once it has been added |
| `…/documents/{id}` | Title, file details, `processingStatus`, `processingProgress`, `processingError`, `totalChapters`, `completedChapters`, `currentChapterId`, `sample` for the sample book, `readLanguage` when it isn't the book's own |
| `…/documents/{id}/chapters/{id}` | Number, title, pages, summary, `keyConcepts`, `games` (ready or unavailable), `audiobookStatus`, `gameLanguage` when it isn't the book's own, `translations.{language}` (status, progress, title, games), `readings.{language}` (status and progress of the translated text) |
| `…/chapters/{id}/games/{id}` | `gameContent` as a JSON string, `status`, `plays`. **Contains answers** |
| `users/{uid}/gameSessions/{id}` | Puzzle and saved state as JSON strings, result, XP. **Contains answers** |
| `users/{uid}/chapterProgress/{id}` | Exists once a chapter is unlocked: `completedGameTypes`, `perfectGameTypes`, `chapterStatus`, `readAt` (the reader's place), `readPercent` |
| `users/{uid}/gameQueues/{id}` | `gameOrder`, `done`, `cycleNumber`, `lastGameType` |
| `users/{uid}/audiobooks/{id}` | Status, `language`, segments with lengths, `duration`, `position` |
| `users/{uid}/achievements/{id}` | Badge and `unlockedAt` |
| `users/{uid}/daily/{yyyy-mm-dd}` | Games, XP, answers and seconds for one day |
| `users/{uid}/concepts/{hash}` | Right and wrong counts for one idea |
| `users/{uid}/quests/{yyyy-mm-dd}` | The day's three games |
| `users/{uid}/revisions/{id}` | One short revision round. **Contains answers** |
| `users/{uid}/readingSessions/{id}` | One stretch of reading or listening |
| `users/{uid}/quotas/{kind-day}` | Daily limits |
| `jobs/{id}` | Background work: `status`, `leaseUntil`, `crashes` |

Large content is in file storage (`STORAGE_DRIVER`) under `users/{uid}/documents/{id}/`: `original.*`, `extracted.json`, `chapters/*.json`, `knowledge/*.json` (also one for each language), `translations/*.json` (translated text, shared by reading and audio, and work saved while translating games) and `audio/{audiobook}/*.mp3`.

**Upstash Vector**: one entry per passage of about 900 characters, with the ID `{chapterId}-k0001`. The ID is stable, so retries overwrite instead of duplicating. Metadata: `userId`, `documentId`, `chapterId`, `chunkId`, `pageNumber`, `sectionTitle`, `language`, `text`. Searches filter on the `userId` from the token, and results are checked against it again.
