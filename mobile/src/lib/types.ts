export type GameType = "millionaire" | "wordle" | "crossword" | "memory" | "order" | "connections" | "hangman" | "wordsearch" | "rap" | "antakshari" | "spotlie";
export type ChapterStatus = "locked" | "unlocked" | "in_progress" | "completed";
export type ProcessingStatus = "queued" | "extracting" | "detecting_chapters" | "generating_content" | "generating_embeddings" | "completed" | "failed";

export interface Doc {
  id: string;
  title: string;
  originalFileName: string;
  fileType: string;
  /** Its pages are pictures, which Sarvam reads. */
  scanned?: boolean;
  /** The book every new account starts with. */
  sample?: boolean;
  language: string | null;
  totalPages: number | null;
  totalChapters: number;
  completedChapters: number;
  readyChapters: number;
  /** Chapters whose games are being made now. Missing from an older API. */
  chaptersInProgress?: { chapterNumber: number; percent: number }[];
  completionPercentage: number;
  currentChapterId: string | null;
  processingStatus: ProcessingStatus;
  processingProgress: number;
  processingError: { code: string; message: string; retryable: boolean } | null;
}
export interface ChapterItem {
  id: string;
  documentId: string;
  chapterNumber: number;
  title: string;
  startPage: number | null;
  endPage: number | null;
  estimatedReadingTime: number;
  status: ChapterStatus;
  completedGames: GameType[];
  totalGames: number;
  /** Wins that finish the chapter. */
  gamesNeeded: number;
  processingStatus?: string;
  completionPercentage: number;
  stars: number;
  audiobookStatus: "none" | "generating" | "completed" | "failed";
}
export interface ChapterDetail extends Omit<ChapterItem, "completedGames" | "totalGames"> {
  documentTitle: string;
  wins: number;
  /** How far the reader got in the text, or null before they open it. */
  readPercent: number | null;
  summary: string | null;
  keyConcepts: { name: string; explanation: string; page: number | null }[];
  regenerating: boolean;
  /** The language of the games, summary and key ideas. `progress` counts to 100 while a new one is made. */
  language: {
    original: string; current: string; status: "ready" | "working" | "failed"; progress: number; error: string | null;
    languages: { code: string; name: string; nativeName: string; status: "none" | "ready" | "working" | "failed" }[];
  };
  games: { id: string; type: GameType; status: "ready" | "unavailable" | "pending"; completed: boolean; perfect: boolean }[];
}
export interface GameQueue {
  next: { id: string; type: GameType } | null;
  order: { id: string; type: GameType; done: boolean; available: boolean }[];
  cycle: number;
}
export interface Profile {
  language?: string | null;
  displayName: string;
  email: string | null;
  totalXP: number;
  level: number;
  levelStart: number;
  nextLevelAt: number;
  streak: number;
  activeToday: boolean;
  longestStreak: number;
  stats: {
    booksUploaded: number; chaptersCompleted: number; booksCompleted: number; gamesPlayed: number; gamesWon: number;
    readingSeconds: number; listeningSeconds: number; accuracy: number | null;
  };
}
export interface Achievement { id: string; title: string; description: string; unlockedAt?: string | null }
export interface QuestTask { gameId: string; gameType: GameType; chapterId: string; chapterTitle: string; documentTitle: string; done: boolean; reason: "next" | "revision" }
export interface Dashboard {
  profile: Profile;
  continueReading: Doc[];
  adventure: { documentId: string; documentTitle: string; chapterId: string; chapterTitle: string; chapterNumber: number; next: { id: string; type: GameType } | null; wins: number; gamesNeeded: number; finished: boolean; started: boolean; sample: boolean } | null;
  revision: { count: number; ideas: string[] };
  dailyQuest: { day: string; tasks: QuestTask[] };
  recentAchievements: Achievement[];
}
export interface ConceptStat { name: string; chapterId: string; chapterTitle: string; accuracy: number; attempts: number }
export interface Analytics {
  profile: Profile;
  days: { day: string; games: number; xp: number; minutes: number; correct: number; incorrect: number }[];
  achievements: Achievement[];
  needsRevision: ConceptStat[];
  strongest: ConceptStat[];
}
export interface ChapterText {
  title: string; language: string; original: string; paragraphs: string[];
  /** Where the reader stopped. */
  paragraph: number;
  /** While it is working, `paragraphs` holds what is translated so far. */
  status: "ready" | "working" | "failed"; progress: number; error: string | null;
  languages: ChapterDetail["language"]["languages"];
}
export interface AudioLanguages {
  title: string;
  original: string;
  last: string | null;
  /** The language chosen for the whole book. */
  preferred: string;
  languages: { code: string; name: string; nativeName: string; status: "none" | Audiobook["generationStatus"] }[];
}
export interface Audiobook {
  id: string; chapterId: string; language: string; title: string; chapterNumber: number; documentId: string; generationStatus: "queued" | "generating" | "completed" | "failed";
  progress: number; duration: number; position: number; error: { message: string } | null;
  segments: { index: number; duration: number; url: string; needsAuth: boolean }[];
}

export type Mark = "correct" | "present" | "absent";
export type Cell = [number, number];
export interface Group { category: string; words: string[]; explanation: string; level: number }
export interface Views {
  millionaire: {
    number: number; total: number; ladder: number[]; used: string[]; removed: number[]; note: string | null; maxWrong: number; results: boolean[];
    question: { id: string; text: string; options: string[]; difficulty: string } | null;
  };
  wordle: { alphabet?: Record<string, string>; length: number; tries: number; definition: string; hint: string | null; guesses: { word: string; marks: Mark[] }[]; answer: string | null };
  crossword: {
    alphabet?: Record<string, string>; rows: number; cols: number; active: string[]; cells: Record<string, string>; revealed: string[];
    entries: { id: string; number: number; row: number; col: number; dir: "across" | "down"; length: number; clue: string; solved: boolean }[];
  };
  memory: { moves: number; pairs: number; cards: { id: number; side: "left" | "right"; text: string; matched: boolean }[] };
  order: {
    title: string; basis: string; tries: number; maxTries: number; order: number[]; right: boolean[] | null;
    cards: { id: number; text: string }[]; solution: string[] | null; explanation: string | null;
  };
  connections: { mistakesLeft: number; found: Group[]; words: string[]; missed: Group[] };
  hangman: {
    alphabet?: Record<string, string>; definition: string; slots: (string | null)[]; answer: string | null; right: string[]; wrong: string[]; attemptsLeft: number; maxAttempts: number;
    hintAvailable: boolean; clue: string | null;
  };
  wordsearch: {
    alphabet?: Record<string, string>; grid: string[]; found: { word: string; from: Cell; to: Cell }[]; hints: { word: string; cell: Cell }[];
    words: { word: string; clue: string; found: boolean }[]; missed: { word: string; from: Cell; to: Cell }[];
  };
  rap: { title: string; current: number; total: number; bars: { setup: string; punch: string; options: string[]; word: string | null; correct: boolean | null }[] };
  antakshari: {
    number: number; total: number; results: boolean[]; streak: number; topStreak: number; chancesLeft: number; hasHinglish: boolean; chain: string[];
    round: { kind: "riddle" | "quote" | "next"; clue: string; hinglish: string | null; link: string | null; hint: string | null } | null;
  };
  spotlie: { title: string; lies: number; caught: number; streak: number; chancesLeft: number; lines: { text: string; mark: "caught" | "wrong" | "missed" | null; truth: string | null }[] };
}
export interface Session<T extends GameType = GameType> {
  sessionId: string; gameId: string; gameType: T; chapterId: string; documentId: string; startedAt: string; finished: boolean; view: Views[T];
  feedback?: Record<string, unknown>;
}
export interface Outcome {
  gameId: string; gameType: GameType; chapterId: string; documentId: string; won: boolean; score: number; accuracy: number; correct: number; incorrect: number; hintsUsed: number;
  perfect: boolean; seconds: number; replay: boolean; xpEarned: number; level: number; leveledUp: boolean; awards: { label: string; xp: number }[];
  reviews: { prompt: string; answer: string; explanation: string; correct: boolean; page?: number }[];
  achievements: Achievement[]; chapterCompleted: boolean; bookCompleted: boolean; unlockedChapterId: string | null;
  wins: number; winsNeeded: number; chapterTitle: string; documentTitle: string;
}
export interface AudioScript { paragraphs: string[]; starts: { paragraph: number; at: number }[] }
export interface RevisionRound { id: string; questions: { question: string; options: string[]; concept: string; chapterId: string; chapterTitle: string }[] }
export interface RevisionResult { correct: boolean; answer: number; explanation: string; finished: boolean; right: number; total: number; xpEarned: number }
export interface GameProps<T extends GameType> {
  view: Views[T];
  finished: boolean;
  busy: boolean;
  gameId: string;
  sessionId: string;
  /** Sends a move to the server. Resolves to null if it was refused or the network failed; a message is already on screen. */
  play(move: Record<string, unknown>): Promise<{ view: Views[T]; feedback: Record<string, unknown>; finished: boolean } | null>;
}
