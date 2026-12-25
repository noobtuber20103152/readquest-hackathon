import type { GameType } from "./types";

export const color = {
  page: "#EDF5F8",
  card: "#FFFFFF",
  ink: "#1B2A4A",
  soft: "#52617F",
  line: "#CFDEE6",
  ribbon: "#D61F4B",
  ribbonPale: "#FBE1E8",
  gold: "#FFB81C",
  goldPale: "#FFF1CC",
  leaf: "#137A50",
  leafPale: "#D8F1E5",
  sky: "#C4E4F1",
} as const;

export const font = {
  display: "Baloo2_700Bold",
  heavy: "Baloo2_800ExtraBold",
  body: "Hind_400Regular",
  strong: "Hind_600SemiBold",
  reading: "Literata_400Regular",
} as const;

export type IconName = keyof typeof import("@expo/vector-icons/build/MaterialCommunityIcons").default.glyphMap;
/** Each game is a cloth-bound volume: its own cover colour, and a height for its place on the shelf. */
export const GAMES: Record<GameType, { name: string; goal: string; cloth: string; text: string; height: number; icon: IconName }> = {
  millionaire: { name: "Millionaire", goal: "Climb ten questions, from easy to expert", cloth: "#1F3A93", text: "#FFFFFF", height: 138, icon: "diamond-stone" },
  wordle: { name: "Wordle", goal: "Find the five-letter word in six tries", cloth: "#137A50", text: "#FFFFFF", height: 122, icon: "alphabetical-variant" },
  crossword: { name: "Crossword", goal: "Fill the grid from the clues", cloth: "#FFB81C", text: "#1B2A4A", height: 146, icon: "grid" },
  memory: { name: "Memory", goal: "Pair up ideas that belong together", cloth: "#A3307F", text: "#FFFFFF", height: 128, icon: "cards-outline" },
  order: { name: "Order It", goal: "Put the steps in the right order", cloth: "#0B7285", text: "#FFFFFF", height: 142, icon: "sort-variant" },
  connections: { name: "Connect", goal: "Sort sixteen words into four groups", cloth: "#6A3FB5", text: "#FFFFFF", height: 124, icon: "link-variant" },
  hangman: { name: "Hangman", goal: "Reveal the word a letter at a time", cloth: "#B8430F", text: "#FFFFFF", height: 134, icon: "format-letter-case" },
  wordsearch: { name: "Word Hunt", goal: "Find the words hidden in the grid", cloth: "#7CC6E8", text: "#1B2A4A", height: 120, icon: "text-search" },
  rap: { name: "Concept Rap", goal: "Finish each rhyme on the beat", cloth: "#1B2A4A", text: "#FFB81C", height: 144, icon: "microphone-variant" },
  antakshari: { name: "Antakshari", goal: "Say the answer and keep the chain going", cloth: "#F28C28", text: "#1B2A4A", height: 126, icon: "account-voice" },
  spotlie: { name: "Spot the Lie", goal: "Buzz the three lies in the story", cloth: "#8C1C3F", text: "#FFFFFF", height: 136, icon: "alarm-light-outline" },
};
