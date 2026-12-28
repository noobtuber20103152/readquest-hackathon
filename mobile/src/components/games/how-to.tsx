import { View } from "react-native";
import { t } from "@/lib/i18n";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { color, themed } from "@/lib/theme";
import type { GameType } from "@/lib/types";
import { Button, Icon, T } from "../ui";

/** How to win, in one line. The games with music explain themselves before they start. */
export const HOW_TO: Partial<Record<GameType, string>> = {
  millionaire: "Answer all ten questions. Your third wrong answer ends the run.",
  wordle: "Guess the word in six tries. A bar under a letter means right place, and a dot means wrong place.",
  crossword: "Tap a square, read its clue and type the word. Fill every square to win.",
  memory: "Turn over two cards at a time. Match every idea with its meaning to win.",
  order: "Drag the cards into the right order. You have three tries.",
  connections: "Pick four words that belong together, then check them. Find all four groups with fewer than four mistakes.",
  hangman: "Tap letters to find the word. Seven wrong letters end the game.",
  wordsearch: "Drag across the letters to mark a word. Words run in any direction, even backwards.",
};
export function HowTo({ game, open, onClose }: { game: GameType; open: boolean; onClose: () => void }) {
  const { learned } = usePrefs();
  const rule = HOW_TO[game];
  if (!rule || (learned.includes(game) && !open)) return null;
  const close = () => {
    if (!learned.includes(game)) setPrefs({ learned: [...learned, game] });
    onClose();
  };
  return (
    <View style={st.card} accessibilityLiveRegion="polite">
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Icon name="trophy-outline" />
        <View style={{ flex: 1 }}><T kind="strong">{t("How to win")}</T><T>{t(rule)}</T></View>
      </View>
      <Button kind="quiet" label="Got it" onPress={close} style={{ minHeight: 44, alignSelf: "flex-end" }} />
    </View>
  );
}
const st = themed(() => ({
  card: { backgroundColor: color.goldPale, borderRadius: 12, paddingTop: 12, paddingHorizontal: 12, marginBottom: 14 },
}));
