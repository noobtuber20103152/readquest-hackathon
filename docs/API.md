# API

Base URL: `http://localhost:3000/api` in development.

Every request except `/health` and `/jobs/run` needs `Authorization: Bearer <Firebase ID token>`. The user is always taken from the token, never from the request. Send `x-timezone` (for example `Asia/Kolkata`) so days and streaks match the reader's clock.

Errors look like `{ "error": { "code": "chapter_locked", "message": "Finish the previous chapter to unlock this one." } }`. `message` is safe to show.

| Method | Path | Body | Does |
|---|---|---|---|
| POST | `/documents/upload` | `fileName, fileSize, language?` | Creates a document, returns `documentId` and where to PUT the file. `language` (such as `en` or `hi`) helps when the pages are a scan |
| PUT | `/documents/:id/file` | file bytes | Upload target for browsers, and for storage without signed URLs |
| POST | `/documents/process` | `documentId` | Starts processing, or retries after a failure |
| GET | `/documents?limit&cursor` | | Library, most recent first |
| GET | `/documents/:id` | | One document |
| DELETE | `/documents/:id` | | Deletes it with its files, vectors, games and progress |
| POST | `/documents/sample` | | Adds the sample book, for a reader who doesn't have it. New accounts get it by themselves |
| POST | `/documents/:id/language` | `language` | Sets the one language the whole book is read, heard and played in |
| GET | `/documents/:id/status` | | Status, percent and error |
| GET | `/documents/:id/chapters` | | Chapters with lock state |
| GET | `/documents/:id/progress` | | Document and chapters, for the map |
| GET | `/chapters/:id` | | Summary, key ideas and game states |
| GET | `/chapters/:id/text` | | Text for reading, in the chosen language. While `status` is `working`, `paragraphs` holds what is translated so far |
| POST | `/chapters/:id/text/language` | `language` | Sets the language the book is read in, and starts on this chapter. Send it again to retry |
| PUT | `/chapters/:id/text/position` | `paragraph, of` | Remembers how far the reader has got |
| POST | `/chapters/:id/text/find` | `passage?, prompt?, answer?` | Finds the paragraph that a search result or a game's question comes from |
| POST | `/chapters/:id/activity` | `kind: read or listen, seconds` | Records time spent |
| POST | `/chapters/:id/games/generate` | | Tries again to build missing games, in the chosen language |
| POST | `/chapters/:id/games/language` | `language` | Sets the language of the whole book's games and starts on this chapter. `language.status` and `language.progress` in `/chapters/:id` show how far it is. Starting a game before then returns `games_not_ready` |
| GET | `/chapters/:id/games/next` | | Next game and the shuffled order |
| GET | `/chapters/:id/audiobook` | | The languages it can be heard in, which are recorded, and the last one heard |
| POST | `/chapters/:id/audiobook` | `language?` | Creates the audiobook in that language (the book's own if left out), or returns the existing one. A translated one has the ID `{chapterId}-{language}` |
| GET | `/audiobooks/:id/status` | | Progress, then segments with playable URLs |
| GET | `/audiobooks/:id/script` | | The text being read aloud, and roughly when each paragraph starts |
| PUT | `/audiobooks/:id/position` | `position` | Saves the place, in seconds |
| GET | `/audiobooks/:id/segments/:n` | | Audio relay for storage without signed URLs (local only) |
| POST | `/games/:id/start` | `restart?` | Starts or resumes a session |
| POST | `/games/:id/submit` | `sessionId, move` | Plays one move, returns `view` and `feedback` |
| GET | `/games/:id/lines/:key?session=` | | A playable URL for one spoken line of an audio game. Records it the first time |
| GET | `/games/:id/lines/:key/audio?session=` | | Audio relay for storage without signed URLs (local only) |
| POST | `/games/:id/complete` | `sessionId` | Scores a finished game. Safe to repeat |
| GET, PATCH | `/users/me` | `displayName?, language?` | Profile. `language` is used for new books |
| POST, DELETE | `/users/me/push` | `token` | Adds or removes a phone that hears when a book is ready |
| POST | `/revision` | | Starts a short set of questions on ideas the reader keeps missing |
| POST | `/revision/:id` | `index, option` | Answers one of them |
| GET | `/users/me/dashboard` | | Home screen and daily quest |
| GET | `/users/me/analytics` | | 28 days, achievements, strong and weak concepts |
| GET | `/search?q=` | | Search by meaning in the reader's own books |
| GET, POST | `/jobs/run` | | Runs waiting jobs. Needs `Bearer CRON_SECRET` |
| GET | `/health` | | Liveness |

## Moves

All games also accept `{ "type": "giveUp" }`.

| Game | Moves |
|---|---|
| millionaire | `{type:"answer", option:0-3}`, `{type:"lifeline", name:"fifty" or "hint" or "askAi"}` |
| wordle | `{type:"guess", word}`, `{type:"hint"}` |
| crossword | `{type:"fill" or "check", cells:{"row,col":"A"}}`, `{type:"revealLetter", cell, cells}`, `{type:"revealWord", entry, cells}` |
| memory | `{type:"flip", a, b}` |
| order | `{type:"submit", order:[cardIds]}` |
| connections | `{type:"group", words:[4]}` |
| hangman | `{type:"letter", letter}`, `{type:"hint"}` |
| wordsearch | `{type:"select", from:[row,col], to:[row,col]}`, `{type:"hint"}` |
| rap | `{type:"pick", option}`, `{type:"say", …}`, `{type:"miss"}` |
| antakshari | `{type:"say", …}`, `{type:"hint"}`, `{type:"miss"}` |
| spotlie | `{type:"buzz", line}`, `{type:"finish"}` |

`say` takes either `heard` (typed text) or a recording of up to 30 seconds: `audio` (base64) and `format` (`m4a`, `webm` or `wav`). An answer that matches nothing comes back once with `retry: true`.

## Letters

Word games in an Indian script send one stand-in character for each letter, because a letter such as `क्षि` is several characters long. `view.alphabet` maps each stand-in to the letter to show. Moves send the stand-ins back.

## XP

Paid for the first win of each game type in a chapter: 20, plus 15 for a perfect game, 10 for no hints, and Millionaire's per-question rewards (10, 20, 30, 50), 5 per word in Concept Rap, and streak bonuses in Antakshari and Spot the Lie. Finishing a chapter (five different wins, or all of them if it has fewer) pays 100 and a book 250. Losses and replays pay nothing.
