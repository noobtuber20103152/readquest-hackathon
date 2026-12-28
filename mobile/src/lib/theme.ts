import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from "react-native";
import type { GameType } from "./types";

const light = {
  page: "#EDF5F8", card: "#FFFFFF", ink: "#1B2A4A", soft: "#52617F", line: "#CFDEE6",
  ribbon: "#D61F4B", ribbonPale: "#FBE1E8", gold: "#FFB81C", goldPale: "#FFF1CC", leaf: "#137A50", leafPale: "#D8F1E5", sky: "#C4E4F1",
  /** Text on top of `ink`, of `gold` and of `leaf`. */
  onInk: "#FFFFFF", onGold: "#1B2A4A", onLeaf: "#FFFFFF",
  /** The panel that songs and stories are performed on. White text goes on it in both themes. */
  stage: "#1B2A4A",
  board: "#1B2A4A", key: "#D5E3EA", edge: "#A9BECB", faint: "#E4EEF3", road: "#FFFFFF", plum: "#A3307F",
  /** Strokes under the letters of a word search. */
  found: "#A9DDBE", drawing: "#7CC6E8", hint: "#FFB81C",
};
export type Palette = Record<keyof typeof light, string>;
const dark: Palette = {
  page: "#111724", card: "#1C2536", ink: "#E6ECF7", soft: "#A4B1CA", line: "#34415C",
  ribbon: "#EB4A71", ribbonPale: "#4B2032", gold: "#FFB81C", goldPale: "#473A16", leaf: "#4CC38A", leafPale: "#173D2D", sky: "#15263A",
  onInk: "#111724", onGold: "#1B2A4A", onLeaf: "#0D1B14",
  stage: "#26334F", board: "#55657F", key: "#2C3850", edge: "#51617F", faint: "#222D41", road: "#2D3B55", plum: "#F08AD0",
  found: "#2A6B4B", drawing: "#2D6E93", hint: "#80620E",
};

/** The colours in use. They change in place when the theme does, so read them while rendering, never once at the top of a file. */
export const color: Palette = { ...light };
let version = 0;
export const isDark = () => color.page === dark.page;
export function applyTheme(night: boolean) {
  Object.assign(color, night ? dark : light);
  version++;
}
/** Styles that follow the theme. Used in place of `StyleSheet.create`, which would keep the first theme's colours. */
export function themed<S extends Record<string, ViewStyle | TextStyle | ImageStyle>>(make: () => S): S {
  let made = {} as S;
  let from = -1;
  return new Proxy({} as S, {
    get(_, key) {
      if (from !== version) [made, from] = [StyleSheet.create(make()) as S, version];
      return made[key as keyof S];
    },
  });
}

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
