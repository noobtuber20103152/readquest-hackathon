# PRODUCT REQUIREMENTS DOCUMENT (PRD)
# ReadQuest — Turn Reading Into a Game

**Product Type:** AI-powered gamified reading and learning application  
**Platform:** iOS and Android  
**Framework:** Expo + React Native + TypeScript  
**Backend:** Firebase  
**AI Provider:** Sarvam AI + LLM provider abstraction  
**Vector Database:** Upstash Vector  
**Authentication:** Firebase Authentication  
**Database:** Cloud Firestore  
**File Storage:** Firebase Storage

---

# 1. Product Overview

## 1.1 Product Vision

ReadQuest is an AI-powered gamified reading application that transforms books, PDFs and documents into interactive learning experiences.

Instead of simply reading documents and forgetting what they learned, users can play different mini-games generated from their reading material.

Every uploaded document is automatically processed by AI, divided into chapters, and converted into interactive games.

Users progress through chapters, earn XP, unlock achievements, listen to audiobooks and track their learning journey through a game-like progression system inspired by Candy Crush.

**Core philosophy:**

Read → Play → Remember → Progress.

## 1.2 Problem Statement

People consume a significant amount of educational content but struggle to:

- Maintain consistent reading habits.
- Remember information after reading.
- Stay engaged with long documents and books.
- Test their understanding of what they have read.
- Revise previously learned concepts.
- Track meaningful learning progress.

ReadQuest addresses these problems by turning passive reading into active, gamified learning.

## 1.3 Target Audience

Primary audiences:

- Students.
- Software developers and technical professionals.
- People who read educational books.
- Self-learners.
- Professionals interested in continuous learning.

## 1.4 Core Value Proposition

Upload any supported document and let AI transform it into a personalized learning game.

Users don't need to manually create quizzes, flashcards or questions.

ReadQuest generates the learning experience automatically.

---

# 2. Technology Stack

The application must use the following technologies.

| Layer | Technology | Responsibility |
|---|---|---|
| Mobile application | Expo + React Native | Application UI |
| Language | TypeScript | Type safety |
| Navigation | Expo Router | Navigation |
| Styling | NativeWind or a consistent React Native styling system | UI styling |
| Authentication | Firebase Auth | User authentication |
| Regular database | Cloud Firestore | User and application data |
| File storage | Firebase Storage | Uploaded documents and audio |
| Vector database | Upstash Vector | Semantic search and retrieval |
| AI provider | Sarvam AI | Document processing, Indian language support, speech and translation where supported |
| LLM | Configurable LLM provider | Content extraction and game generation |
| Background processing | Server-side job workers | Document processing and audio generation |
| Audio playback | Expo Audio | Audiobook playback |
| Backend | Firebase Cloud Functions or a separate TypeScript backend | Secure APIs and processing orchestration |

### Important architecture requirements

1. Never expose API keys inside the Expo application.
2. All AI API calls must happen through a secure backend.
3. Firebase Admin SDK must be used for privileged server-side operations.
4. Upstash Vector credentials must remain on the backend.
5. Implement an AI provider abstraction so the LLM can be changed without rewriting the application.
6. Use Sarvam AI wherever its available APIs are suitable, especially for Indian language processing, translation and speech.
7. Do not assume Sarvam provides every required document-parsing capability. Use a document extraction layer and integrate Sarvam for the supported AI tasks.

---

# 3. Application Features

The application consists of seven primary modules.

1. Authentication and user onboarding.
2. Document upload and AI processing.
3. Chapter-based learning.
4. Eight interactive mini-games.
5. Candy Crush-inspired progression system.
6. Audiobook generation and playback.
7. User progress and analytics.

---

# 4. Feature 1: Authentication and Onboarding

## 4.1 Authentication

Implement Firebase Authentication.

Required authentication methods:

- Google Sign-In.
- Email and password.
- Sign out.
- Password reset.
- Persistent login session.

Use appropriate Expo-compatible Firebase authentication integrations.

## 4.2 Onboarding

On first launch, introduce the user to ReadQuest.

Suggested onboarding screens:

**Screen 1: Welcome to ReadQuest**

"Stop reading and forgetting. Start reading and remembering."

**Screen 2: Upload your first document**

Explain that users can upload PDFs and supported document formats.

**Screen 3: Learn through games**

Introduce the eight mini-games.

**Screen 4: Start your adventure**

Take the user to the main dashboard.

---

# 5. Feature 2: Document Upload and AI Processing

This is one of the most important features of ReadQuest.

## 5.1 Document Upload

Users should be able to upload educational documents and books.

Initial supported formats:

- PDF
- DOCX
- TXT
- EPUB (if supported by the selected extraction library)

Document upload methods:

- Device file picker.
- Share/open-with integration where feasible.
- Previously uploaded documents from the user's library.

For the initial MVP, prioritize PDF, DOCX and TXT.

Store original documents in Firebase Storage.

## 5.2 Document Processing Pipeline

When a document is uploaded, automatically initiate a background processing job.

Processing workflow:

1. Upload the document to Firebase Storage.
2. Create a document record in Firestore.
3. Create a processing job.
4. Extract document text.
5. Detect document language.
6. Extract document metadata.
7. Identify chapter boundaries.
8. Divide the document into chapters and smaller semantic chunks.
9. Generate chapter summaries.
10. Extract important concepts, definitions, facts and events.
11. Generate questions and game-specific content.
12. Generate embeddings for semantic retrieval.
13. Store vectors in Upstash Vector.
14. Store structured document and game data in Firestore.
15. Mark the document as ready.

The user should see processing progress in the application.

### Processing statuses

- Uploaded
- Queued
- Extracting
- Detecting chapters
- Generating game content
- Generating embeddings
- Completed
- Failed

Allow users to retry failed processing jobs.

## 5.3 Chapter Detection

AI must automatically identify chapters using:

- Chapter headings.
- Section headings.
- Document structure.
- Page boundaries.
- Semantic content changes.

If a document does not have explicit chapters, the AI should create logical learning sections.

For every chapter, extract:

| Field | Description |
|---|---|
| Chapter ID | Unique identifier |
| Chapter title | Detected or generated title |
| Chapter number | Sequential number |
| Start page | Starting page |
| End page | Ending page |
| Original text | Extracted chapter content or reference |
| Summary | Short chapter summary |
| Key concepts | Important ideas |
| Definitions | Important terms and meanings |
| Important facts | Facts and information |
| Events | Events or processes in sequence |
| Estimated reading time | Approximate duration |
| Processing status | Current chapter status |

Keep references to the original page numbers wherever possible.

## 5.4 AI Content Generation

Generate structured learning material from each chapter.

The AI should extract:

- Important words.
- Definitions.
- Related concepts.
- Important people and entities.
- Events and sequences.
- Facts.
- Examples.
- Relationships between concepts.
- Questions and answers.
- Distractor answers for quizzes.

All generated content must be grounded in the source chapter.

Do not invent facts or create questions whose answers cannot be supported by the source material.

Each generated question should ideally contain:

- Question ID.
- Question text.
- Correct answer.
- Explanation.
- Difficulty.
- Source chapter ID.
- Source page or passage reference.

---

# 6. Feature 3: Eight Interactive Mini-Games

Every chapter should have all eight game modes available.

Game content must be generated from the current chapter.

The eight selected games are:

1. Who Wants to Be a Millionaire?
2. Wordle – Guess the Missing Concept.
3. Crossword – Find the Hidden Words.
4. Memory Match – Match the Concepts.
5. Order It – Put the Events in Sequence.
6. NYT Connections – Find the Related Concepts.
7. Hangman – Reveal the Word.
8. Word Search.

Each game must have its own dedicated interactive screen and gameplay logic.

## 6.1 Game 1: Who Wants to Be a Millionaire?

**Objective:** Answer multiple-choice questions and progress through increasingly difficult levels.

### Gameplay

- Display one question at a time.
- Show four answer options.
- User selects one answer.
- Correct answer advances to the next question.
- Incorrect answer ends the current run or triggers a configured retry.
- Show explanations after answers.

### Question progression

Generate 10 questions per game session.

| Question | Difficulty | Reward |
|---|---|---|
| 1–3 | Easy | 10 XP |
| 4–6 | Medium | 20 XP |
| 7–9 | Hard | 30 XP |
| 10 | Expert | 50 XP |

### Lifelines

Implement:

- 50:50: Remove two incorrect answers.
- Hint: Provide a contextual clue.
- Ask AI: Explain the concept without directly revealing the answer.

Each lifeline can be used once per game session.

### Completion

Display:

- Final score.
- Questions answered correctly.
- XP earned.
- Accuracy percentage.
- Explanations for incorrect answers.

## 6.2 Game 2: Wordle – Guess the Missing Concept

**Objective:** Guess a hidden word related to the chapter.

### Gameplay

- AI selects a meaningful word from the chapter.
- Display an empty word grid.
- User enters guesses.
- Allow six attempts.
- Use Wordle-style colour feedback.

Colour rules:

- Green: Correct letter and position.
- Yellow: Correct letter, incorrect position.
- Grey: Letter not present.

### Additional functionality

- Display a definition or contextual hint.
- Provide an optional second hint.
- Show the correct answer after the final failed attempt.
- Display a short explanation of the concept.

Only generate valid words with a supported game length. For the initial MVP, use five-letter words and allow the AI generation service to validate word length and spelling.

## 6.3 Game 3: Crossword – Find the Hidden Words

**Objective:** Complete a crossword using important concepts from the chapter.

### Gameplay

- Generate crossword puzzles automatically.
- Display an interactive crossword grid.
- Show Across and Down clues.
- Allow users to select a cell.
- Allow keyboard input.
- Highlight the active word.
- Validate completed answers.

### Features

- Reveal a letter.
- Reveal a word.
- Check completed puzzle.
- Track completion time.
- Show explanations for the answers.

The backend must generate a valid crossword structure with verified word intersections.

Do not generate only a list of clues. Generate a complete valid grid with answer positions and clue mappings.

## 6.4 Game 4: Memory Match – Match the Concepts

**Objective:** Match related concepts by flipping cards.

### Gameplay

Generate matching pairs from chapter content.

Examples:

- Concept ↔ Definition.
- Person ↔ Contribution.
- Event ↔ Description.
- Term ↔ Example.
- Question ↔ Answer.

### Rules

1. Display all cards face down.
2. User flips two cards.
3. If they match, keep them revealed.
4. If they don't match, flip them back after a short delay.
5. Continue until all pairs are matched.

### Features

- Track number of moves.
- Track elapsed time.
- Show matching animations.
- Award XP based on performance.

Generate approximately 6–10 pairs per game session, depending on chapter complexity.

## 6.5 Game 5: Order It – Put the Events in Sequence

**Objective:** Arrange events, processes or concepts in their correct order.

### Gameplay

- AI generates a sequence from chapter content.
- Randomize the items.
- Display draggable cards.
- Users rearrange them into the correct order.
- Submit to validate.

### Supported sequence types

- Historical events.
- Scientific processes.
- Step-by-step procedures.
- Chronological events.
- Logical workflows.

### Example

A chapter discusses a four-stage process.

The user must arrange the four stages correctly.

### Features

- Drag-and-drop interaction.
- Submit answer.
- Show correct sequence.
- Explain why the sequence is correct.
- Award XP based on accuracy.

Only generate this game when the chapter contains a meaningful sequence. If no valid sequence exists, generate a different supported challenge for the session rather than inventing one.

## 6.6 Game 6: NYT Connections – Find the Related Concepts

**Objective:** Group 16 words into four categories, with four words in each category.

### Gameplay

- Display 16 shuffled words in a 4×4 grid.
- Users select four words.
- Submit the selection.
- If correct, remove the group and reveal its category.
- If incorrect, show feedback and reduce the remaining mistake allowance.

### Rules

- Four groups.
- Four words per group.
- Maximum four mistakes.
- Display category difficulty.
- Show a short explanation for every completed group.

### Example

For a chapter about habit formation:

Group 1: Cue, Craving, Response, Reward.

The AI must create additional meaningful categories using concepts supported by the chapter.

### Important validation

- Each word must belong to exactly one category.
- All four categories must be distinct.
- There must be exactly 16 unique words.
- Categories must be unambiguous.
- Avoid overlapping answers wherever possible.

## 6.7 Game 7: Hangman – Reveal the Word

**Objective:** Guess an important word from the chapter.

### Gameplay

- Select a meaningful term from the chapter.
- Display blank letter slots.
- Display an associated definition or hint.
- User guesses letters.
- Incorrect guesses reduce remaining attempts.
- Reveal the word when solved or when attempts are exhausted.

### Features

- On-screen keyboard.
- Remaining attempts.
- Correct and incorrect letter indicators.
- Hint functionality.
- Final explanation.

Generate words and hints from chapter vocabulary.

## 6.8 Game 8: Word Search

**Objective:** Find hidden words in a letter grid.

### Gameplay

- Generate a letter grid.
- Hide 8–12 important words from the chapter.
- Users select letters by dragging across the grid.
- Allow horizontal, vertical and diagonal words.
- Allow forward and backward directions.

### Features

- Highlight selected letters.
- Mark found words.
- Display remaining words.
- Completion percentage.
- Timer.
- XP rewards.

The backend must generate valid word positions and verify that every target word exists in the generated grid.

---

# 7. Game Scheduling and Randomization

This is a critical requirement.

Every chapter must contain all eight game types.

However, the games should appear in a randomized order rather than always following the same sequence.

## 7.1 Equal Frequency Requirement

For each chapter:

- Every game must appear once in a complete eight-game cycle.
- No game should be permanently prioritized.
- Randomize the order of games.
- Avoid repeating the same game consecutively.
- Maintain equal game frequency over complete cycles.

Example:

Chapter 1:

1. Wordle
2. Memory Match
3. Crossword
4. Hangman
5. Millionaire
6. Word Search
7. Order It
8. Connections

Chapter 2:

1. Connections
2. Millionaire
3. Order It
4. Word Search
5. Wordle
6. Crossword
7. Memory Match
8. Hangman

Chapter 3:

Use another randomized sequence.

## 7.2 Scheduling Logic

Implement a shuffle-bag algorithm.

Each chapter maintains its own game queue.

Pseudo-logic:

1. Create an array containing all eight game types.
2. Shuffle the array.
3. Save the resulting queue.
4. Return the next game when requested.
5. When all eight games have been completed, generate a new shuffled queue.
6. Ensure that the first game of the next cycle is not the same as the last game of the previous cycle.

Persist the queue and game completion state in Firestore.

Do not reshuffle on every application restart.

## 7.3 Game Replays

Allow users to replay previously completed games.

However, replays should not change the original game frequency statistics.

Generate fresh questions where appropriate, while preserving chapter grounding.

---

# 8. Feature 4: Candy Crush-Inspired Progression System

This is the primary navigation and engagement system.

Users should experience ReadQuest as a journey through a map.

## 8.1 Chapter Map

Create a vertically scrollable or horizontally navigable level map inspired by Candy Crush.

Each chapter is represented as a level.

Example:

Book: Atomic Habits

- Chapter 1 – Level 1
- Chapter 2 – Level 2
- Chapter 3 – Level 3
- Chapter 4 – Level 4
- Chapter 5 – Level 5

Each level contains eight mini-games.

## 8.2 Level States

Each chapter can have the following states:

**Locked**

- User has not unlocked the chapter.
- Display a lock icon.
- Do not allow access.

**Unlocked**

- User can enter the chapter.
- Display available games.

**In Progress**

- User has started the chapter but has not completed all eight games.

**Completed**

- All eight game types have been completed.
- Display a completion animation and reward.

## 8.3 Progression Rules

- First chapter is unlocked automatically.
- Subsequent chapters unlock after completing all eight game types in the previous chapter.
- Allow users to revisit completed chapters.
- Maintain individual game completion status.
- Show overall book completion percentage.

## 8.4 Visual Design

Create an attractive map with:

- Curved level paths.
- Circular level nodes.
- Locked and unlocked states.
- Completed level indicators.
- Stars and rewards.
- Animated progression.
- Chapter titles.
- Current level indicator.

Do not directly copy Candy Crush artwork, characters or branding. Use it as a UX inspiration.

## 8.5 XP and Rewards

Users earn XP by:

- Completing games.
- Answering correctly.
- Completing games without hints.
- Achieving perfect scores.
- Completing chapters.

Example XP system:

| Activity | XP |
|---|---:|
| Complete a game | 20 |
| Perfect score | +15 |
| Complete without hints | +10 |
| Complete all eight chapter games | 100 |
| Complete a book | 250 |

Prevent users from repeatedly replaying games to farm unlimited XP.

## 8.6 Achievements

Examples:

- First Adventure – Complete your first game.
- Book Explorer – Complete your first chapter.
- Word Master – Win 10 Wordle games.
- Memory Champion – Complete 10 Memory Match games.
- Perfect Reader – Complete a chapter with perfect scores.
- Knowledge Master – Complete an entire book.

---

# 9. Feature 5: Audiobook Generation

Users should be able to listen to any chapter.

## 9.1 Chapter Audiobook

Every chapter must have a Listen button.

When a user clicks Listen:

1. Retrieve the chapter text.
2. Prepare text for speech generation.
3. Convert chapter text into audio using a supported TTS provider.
4. Save generated audio in Firebase Storage.
5. Save audio metadata in Firestore.
6. Allow the user to play the generated audiobook.

Use Sarvam AI TTS wherever its supported models and language capabilities meet the requirements.

Implement a TTS provider abstraction to support alternative providers in the future.

## 9.2 Audio Player

Implement a dedicated audiobook player.

Required controls:

- Play.
- Pause.
- Resume.
- Seek forward.
- Seek backward.
- Playback speed.
- Progress bar.
- Current playback time.
- Total duration.
- Chapter title.
- Background playback where supported.

Playback speed options:

- 0.75x
- 1x
- 1.25x
- 1.5x
- 1.75x
- 2x

## 9.3 Audio Persistence

Do not regenerate audio every time a user opens a chapter.

If an audiobook already exists, play the existing audio.

If generation is in progress, show the generation status.

## 9.4 Audio Languages

Initial language:

- English.

Future language support:

- Hindi.
- Hinglish where technically supported.
- Other Indian languages supported by the selected TTS provider.

## 9.5 Long Document Audio

For long chapters:

- Split text into manageable segments.
- Generate audio segment by segment.
- Maintain the correct playback order.
- Store segment metadata.
- Support resuming playback from the last saved position.

Avoid sending an entire long book in one TTS request.

---

# 10. Feature 6: User Dashboard

Create a home dashboard that provides a quick overview of the user's reading journey.

Required sections:

### Continue Reading

Show recently accessed documents and chapters.

### My Library

Show all uploaded books and documents.

### Daily Quest

Show recommended games for the day.

### Reading Statistics

Display:

- Total books uploaded.
- Total chapters completed.
- Total games played.
- Total games won.
- Total reading time.
- Total audiobook listening time.
- Current XP.
- Current level.

### Recent Achievements

Show recently unlocked badges.

### Continue Your Adventure

Provide a direct link to the current chapter's progression map.

---

# 11. Feature 7: Progress Tracking and Learning Analytics

Progress tracking must go beyond counting completed games.

Track:

- Games attempted.
- Games completed.
- Correct answers.
- Incorrect answers.
- Game completion time.
- Hints used.
- XP earned.
- Chapter completion.
- Book completion.
- Audiobook progress.

## 11.1 Memory and Revision Tracking

Store performance for individual concepts wherever possible.

Example:

A user repeatedly answers questions about a particular concept incorrectly.

The system should identify that concept as needing revision.

Future enhancement:

Introduce spaced repetition based on the user's answer history.

Generate revision challenges from previously completed chapters without changing the original eight-game progression records.

## 11.2 Analytics Dashboard

Show:

- Daily activity.
- Weekly activity.
- Reading streak.
- Game accuracy.
- Chapter completion.
- Strongest knowledge categories.
- Concepts requiring revision.

---

# 12. AI Architecture

AI functionality must be modular.

Do not tightly couple the application to one LLM provider.

## 12.1 AI Responsibilities

The AI system is responsible for:

1. Document understanding.
2. Chapter detection assistance.
3. Chapter summaries.
4. Concept extraction.
5. Question generation.
6. Crossword generation.
7. Wordle word selection.
8. Memory Match pair generation.
9. Sequence generation.
10. Connections category generation.
11. Hangman word generation.
12. Word Search word generation.
13. Audiobook text preparation.
14. Multilingual processing.
15. Content validation.

## 12.2 Sarvam AI Integration

Use Sarvam AI for suitable supported capabilities:

- Indian language document understanding.
- Translation.
- Speech-to-text.
- Text-to-speech.
- Multilingual explanations.
- Voice-based learning in future versions.

Use a suitable LLM for reasoning-intensive tasks such as generating and validating game content.

## 12.3 AI Provider Abstraction

Create a provider architecture.

Example:

AIProvider
- SarvamProvider
- PrimaryLLMProvider
- EmbeddingProvider

Required interfaces:

- extractDocument()
- detectChapters()
- generateSummary()
- extractConcepts()
- generateGameContent()
- validateGameContent()
- generateSpeech()
- generateEmbeddings()

Use actual supported API endpoints and request schemas from the providers' documentation.

Never hardcode provider-specific assumptions into the game UI.

## 12.4 Structured AI Output

All game content must be generated as structured JSON.

Validate the output using Zod schemas before storing it in Firestore.

Example generic structure:

{
  "chapterId": "chapter_001",
  "gameType": "memory_match",
  "difficulty": "medium",
  "content": {},
  "sourceReferences": [],
  "generatedAt": "timestamp",
  "version": 1
}

Each game must have its own detailed schema.

If the LLM returns invalid JSON or invalid game data:

1. Attempt structured-output parsing.
2. Retry generation with validation errors.
3. Apply a limited retry policy.
4. Mark the generation job as failed if validation still fails.

Do not send invalid game content to the mobile application.

---

# 13. Upstash Vector Database

Use Upstash Vector for semantic retrieval of document content.

## 13.1 Embedding Strategy

When processing a document:

1. Split extracted text into semantic chunks.
2. Generate embeddings using a compatible embedding model.
3. Store vectors in Upstash Vector.

Each vector should contain metadata:

- userId
- documentId
- chapterId
- chunkId
- pageNumber
- sectionTitle
- text reference
- language

Use stable IDs to avoid duplicate vectors when processing jobs are retried.

## 13.2 Vector Search Use Cases

- Retrieve relevant chapter passages.
- Ground generated questions.
- Find supporting passages for answers.
- Generate chapter-based explanations.
- Support semantic search across uploaded books.
- Support cross-chapter knowledge retrieval in future versions.

## 13.3 Data Isolation

Every retrieval operation must be restricted to the authenticated user's documents.

Never trust userId supplied by the mobile application.

Derive the authenticated user identity on the backend.

Use metadata filters or another verified isolation mechanism supported by Upstash Vector.

---

# 14. Firebase Database Architecture

Use Cloud Firestore as the primary application database.

Suggested collection structure:

## users

users/{userId}

Fields:

- uid
- displayName
- email
- photoURL
- totalXP
- currentLevel
- readingStreak
- createdAt
- updatedAt

## documents

users/{userId}/documents/{documentId}

Fields:

- title
- originalFileName
- fileType
- storagePath
- fileSize
- language
- totalPages
- totalChapters
- processingStatus
- processingProgress
- createdAt
- updatedAt

## chapters

users/{userId}/documents/{documentId}/chapters/{chapterId}

Fields:

- chapterNumber
- title
- summary
- startPage
- endPage
- estimatedReadingTime
- keyConcepts
- processingStatus
- audiobookStatus
- createdAt

Keep large extracted text in appropriate storage or chunk records rather than creating oversized Firestore documents.

## games

users/{userId}/documents/{documentId}/chapters/{chapterId}/games/{gameId}

Fields:

- gameType
- gameContent
- difficulty
- status
- generationVersion
- createdAt

## gameSessions

users/{userId}/gameSessions/{sessionId}

Fields:

- documentId
- chapterId
- gameId
- gameType
- startedAt
- completedAt
- score
- accuracy
- hintsUsed
- xpEarned
- status

Do not persist every individual interaction unless required. Persist meaningful answers, completion results and resumable game state.

## chapterProgress

users/{userId}/chapterProgress/{progressId}

Fields:

- documentId
- chapterId
- completedGameTypes
- totalGamesCompleted
- chapterStatus
- completionPercentage
- updatedAt

## gameQueues

users/{userId}/gameQueues/{queueId}

Fields:

- documentId
- chapterId
- gameOrder
- currentIndex
- cycleNumber
- lastGameType
- updatedAt

## audiobooks

users/{userId}/audiobooks/{audioId}

Fields:

- documentId
- chapterId
- storagePath
- language
- voice
- duration
- generationStatus
- createdAt

## achievements

users/{userId}/achievements/{achievementId}

Fields:

- achievementType
- title
- description
- unlockedAt

## readingSessions

users/{userId}/readingSessions/{sessionId}

Fields:

- documentId
- chapterId
- startedAt
- endedAt
- duration

---

# 15. Backend API Requirements

Implement backend APIs for the following operations.

| Method | Endpoint | Responsibility |
|---|---|---|
| POST | /documents/upload | Initiate document upload |
| POST | /documents/process | Start processing job |
| GET | /documents/:id/status | Processing status |
| GET | /documents/:id | Retrieve document |
| GET | /documents/:id/chapters | Retrieve chapters |
| GET | /chapters/:id | Retrieve chapter details |
| POST | /chapters/:id/games/generate | Generate missing game content |
| GET | /chapters/:id/games/next | Get next scheduled game |
| POST | /games/:id/start | Start game session |
| POST | /games/:id/submit | Submit answer or result |
| POST | /games/:id/complete | Complete game session |
| GET | /documents/:id/progress | Get document progression |
| POST | /chapters/:id/audiobook | Generate audiobook |
| GET | /audiobooks/:id/status | Get audiobook status |
| GET | /users/me/dashboard | Dashboard information |

These endpoints are logical API contracts. Adapt their routing to the selected backend framework.

For security-sensitive operations, the backend must verify Firebase ID tokens.

The client must not directly update XP, completion status, game rewards or chapter unlocks.

---

# 16. UI/UX Requirements

## 16.1 Design Direction

The application should look like a modern mobile gaming application combined with a premium reading platform.

Design references:

- Candy Crush: Level progression and map navigation.
- Duolingo: Gamification and daily engagement.
- NYT Games: Minimal, focused puzzle interfaces.
- Kindle: Reading experience.
- Spotify: Audiobook playback interface.

Do not copy proprietary assets or branding.

## 16.2 Primary Navigation

Use a bottom tab navigation system.

Tabs:

1. Home
2. My Library
3. Adventure Map
4. Daily Quest
5. Profile

## 16.3 Required Screens

### Authentication
- Welcome.
- Sign in.
- Sign up.
- Forgot password.

### Dashboard
- Home.
- Reading statistics.
- Daily quest.
- Recent documents.

### Library
- Document upload.
- Document list.
- Document details.
- Processing status.

### Chapters
- Chapter list.
- Chapter details.
- Chapter summary.
- Audiobook controls.

### Game
- Game selection.
- Millionaire.
- Wordle.
- Crossword.
- Memory Match.
- Order It.
- Connections.
- Hangman.
- Word Search.
- Game results.

### Progression
- Book map.
- Chapter level map.
- Locked levels.
- Completed levels.
- XP and achievements.

### Profile
- Account details.
- Statistics.
- Achievements.
- Settings.

---

# 17. Non-Functional Requirements

## Performance

- App screens should load quickly.
- Avoid blocking the UI during AI processing.
- Process documents asynchronously.
- Cache generated game content.
- Avoid unnecessary LLM requests.
- Paginate large document and game collections.
- Use optimized lists and animations.

## Reliability

- Support processing retries.
- Prevent duplicate document processing.
- Prevent duplicate XP rewards.
- Preserve game progress after application restarts.
- Recover from interrupted audiobook playback.
- Handle network interruptions gracefully.

## Security

- Secure Firebase Storage.
- Firestore security rules must enforce user ownership.
- Verify Firebase ID tokens on backend APIs.
- Store API keys in server-side secrets.
- Restrict vector searches to the authenticated user.
- Validate document types and sizes.
- Apply upload limits and rate limiting.
- Do not expose private document text in client logs.

## Accessibility

- Support screen readers.
- Provide accessible text sizes.
- Avoid relying exclusively on colours.
- Provide clear touch targets.
- Support keyboard input and appropriate alternative interactions.

---

# 18. Error Handling

Handle these situations explicitly:

- Unsupported document format.
- Corrupted PDF.
- Password-protected PDF.
- Failed text extraction.
- Incorrect chapter detection.
- Empty chapter.
- AI generation failure.
- Invalid game content.
- Embedding generation failure.
- Upstash connection failure.
- Firebase connection failure.
- TTS failure.
- Network interruption during gameplay.

Show meaningful error messages and provide retry options.

Do not mark a document as successfully processed until all required processing stages have completed.

If a single optional game cannot be generated because its source material is unsuitable, provide a clear unavailable state and regenerate or retry rather than inventing content.

---

# 19. MVP Scope

The first release should focus on a complete, working learning journey.

### Phase 1: Foundation

- Expo React Native application.
- Firebase configuration.
- Authentication.
- User dashboard.
- Firebase Storage integration.
- Firestore integration.

### Phase 2: Document Processing

- PDF upload.
- Text extraction.
- Chapter detection.
- Chapter summaries.
- Concept extraction.
- Sarvam AI integration.
- Upstash Vector integration.

### Phase 3: Mini-Games

Implement all eight games:

- Millionaire.
- Wordle.
- Crossword.
- Memory Match.
- Order It.
- Connections.
- Hangman.
- Word Search.

Each game must be playable, validated and connected to real chapter content.

### Phase 4: Progression

- Candy Crush-inspired map.
- Chapter unlocking.
- XP and rewards.
- Game scheduling.
- Completion tracking.
- Achievements.

### Phase 5: Audiobooks

- Chapter text preparation.
- Sarvam TTS integration.
- Audio generation.
- Firebase Storage.
- Playback controls.
- Playback position persistence.

### Phase 6: Polish

- Animations.
- Loading states.
- Error handling.
- Performance optimization.
- Analytics.
- Testing.

---

# 20. Acceptance Criteria

The MVP will be considered functional when the following conditions are met.

### Document Processing

- [ ] User can sign in.
- [ ] User can upload a supported document.
- [ ] Document is stored in Firebase Storage.
- [ ] AI extracts the document text.
- [ ] Chapters are automatically detected.
- [ ] Each chapter has a summary and extracted concepts.
- [ ] Embeddings are stored in Upstash Vector.
- [ ] Processing status is visible.
- [ ] Processing can recover from failures.

### Games

- [ ] All eight game modes are implemented.
- [ ] Game content comes from the current chapter.
- [ ] Each game has valid structured content.
- [ ] Each game has its own interactive interface.
- [ ] Scores and answers are evaluated correctly.
- [ ] Game results are persisted.
- [ ] Games work without an AI API call for every user interaction.
- [ ] Games can be resumed or restarted appropriately.

### Randomization

- [ ] Every chapter has all eight game types.
- [ ] Game order is randomized.
- [ ] Every game appears once per complete cycle.
- [ ] Consecutive cycle boundaries avoid repeating the same game.
- [ ] Game queues persist after app restarts.

### Progression

- [ ] Chapter map resembles a level-based game progression system.
- [ ] First chapter is unlocked.
- [ ] Subsequent chapters unlock according to completion rules.
- [ ] XP is awarded correctly.
- [ ] XP cannot be farmed through duplicate completion requests.
- [ ] Progress persists across devices.

### Audiobook

- [ ] Every eligible chapter has a Listen option.
- [ ] Chapter audio is generated successfully.
- [ ] Generated audio is stored in Firebase Storage.
- [ ] Existing audio is reused.
- [ ] Playback controls work.
- [ ] Playback position persists.

### Security

- [ ] No AI API keys are exposed in the mobile app.
- [ ] Users cannot access other users' documents.
- [ ] Users cannot manipulate XP or progression through client-side requests.
- [ ] Backend operations validate authentication.

---

# 21. Future Features (Not Part of Initial MVP)

Keep the architecture extensible for:

- Multiplayer game challenges.
- Friends and leaderboards.
- AI voice-based quizzes.
- Reading clubs.
- Social sharing of achievements.
- Cross-book knowledge challenges.
- Spaced repetition.
- Browser extension.
- YouTube video learning.
- AI-generated personalized study plans.
- Additional Indian languages.
- EPUB reader with highlights and annotations.

---

# 22. Important Development Instructions for Claude

Follow these instructions while developing ReadQuest.

## Architecture

1. Use Expo React Native with TypeScript.
2. Use a modular and scalable folder structure.
3. Separate UI, business logic, AI services and backend services.
4. Implement reusable components.
5. Implement game engines independently of the UI.
6. Use Zod for validating AI-generated data.
7. Use Firebase as the source of truth for application state.
8. Use Upstash Vector only for semantic retrieval and vector storage.
9. Keep all API credentials on the backend.
10. Implement background jobs for document processing and audiobook generation.

## Game Development

1. Each game must be independently implemented.
2. Each game must have its own content schema.
3. Every game must support loading, playing, success, failure and result states.
4. Game content must be generated from the selected chapter.
5. Validate generated puzzles before presenting them to users.
6. Persist meaningful game progress.
7. Avoid generating new AI content every time a game screen is opened.
8. Cache valid generated content.

## Development Workflow

Do not attempt to implement the entire application in one step.

Follow this order:

1. Set up the project and architecture.
2. Implement Firebase authentication and configuration.
3. Implement document upload and storage.
4. Implement the document processing pipeline.
5. Implement chapter detection and structured extraction.
6. Implement Upstash Vector integration.
7. Build the eight games independently.
8. Connect games to generated chapter content.
9. Implement the randomized game queue.
10. Implement progression and XP.
11. Implement audiobooks.
12. Implement dashboard and analytics.
13. Perform integration and security testing.

After each phase:

- Verify that the implementation works.
- Run TypeScript checks.
- Run relevant tests.
- Fix existing errors.
- Update documentation.
- Do not proceed with broken dependencies.

## Code Quality

- Use strict TypeScript.
- Avoid unnecessary `any` types.
- Avoid duplicating business logic.
- Use environment variables and server-side secrets.
- Implement proper loading and error states.
- Use reusable hooks and services.
- Write tests for game validation and progression.
- Document API contracts.
- Do not use mock data as a substitute for required backend functionality in the completed MVP.

## Deliverables

At the end of development, provide:

1. Complete Expo React Native source code.
2. Backend source code.
3. Firebase configuration and security rules.
4. Firestore data model documentation.
5. Upstash Vector integration.
6. Sarvam AI integration.
7. Environment variable example file.
8. Setup and deployment documentation.
9. Test coverage for core game and progression logic.
10. Instructions to run the application locally.

**Final development objective:**

Deliver a functional ReadQuest MVP where a user can upload a PDF, automatically convert it into chapters, play all eight AI-generated mini-games for each chapter, progress through a Candy Crush-inspired map, earn XP and listen to each chapter as an audiobook.

Prioritize a working end-to-end experience over excessive animations or decorative features.