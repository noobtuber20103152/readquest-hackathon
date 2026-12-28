import { useEffect } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { t } from "@/lib/i18n";
import { fit, type Alphabet } from "@/lib/letters";
import { color, font, themed } from "@/lib/theme";
import type { Mark } from "@/lib/types";
import { Icon } from "../ui";

const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
/** Indian scripts have hundreds of letters, so those puzzles come with the ones to choose from. */
const PER_ROW = 7;
function rowsOf(alphabet: Alphabet) {
  if (!alphabet) return ROWS;
  const keys = Object.keys(alphabet).sort();
  const rows = Math.ceil(keys.length / PER_ROW);
  return Array.from({ length: rows }, (_, i) => keys.slice(Math.round((i * keys.length) / rows), Math.round(((i + 1) * keys.length) / rows)).join(""));
}
export const markOf = (mark: Mark): { back: string; text: string; word: string } => ({
  correct: { back: color.leaf, text: color.onLeaf, word: t("right place") },
  present: { back: color.gold, text: color.onGold, word: t("wrong place") },
  absent: { back: "#6B7891", text: "#FFFFFF", word: t("not in the word") },
})[mark];
export function Keyboard({ onLetter, onDelete, onEnter, marks = {}, used, waiting, disabled, alphabet }: {
  onLetter: (l: string) => void; onDelete?: () => void; onEnter?: () => void; marks?: Partial<Record<string, Mark>>; used?: boolean; /** Letters on their way to the server. */ waiting?: string[]; disabled?: boolean; alphabet?: Alphabet;
}) {
  useEffect(() => {
    if (Platform.OS !== "web" || disabled) return;
    const listen = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!alphabet && /^[a-z]$/i.test(e.key)) onLetter(e.key.toUpperCase());
      else if (e.key === "Backspace") onDelete?.();
      else if (e.key === "Enter") onEnter?.();
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  });
  const key = (l: string) => {
    const m = marks[l];
    const label = alphabet?.[l] ?? l;
    return (
      <Pressable key={l} accessibilityRole="button" accessibilityLabel={m ? `${label}, ${markOf(m).word}` : label} disabled={disabled || (used && !!m) || waiting?.includes(l)} onPress={() => onLetter(l)}
        style={({ pressed }) => [st.key, m && { backgroundColor: markOf(m).back }, m === "absent" && { opacity: 0.55 }, waiting?.includes(l) && { backgroundColor: color.gold }, pressed && { opacity: 0.5 }]}>
        <Text maxFontSizeMultiplier={1.1} style={[st.letter, { fontSize: 19 * fit(label) }, m && { color: markOf(m).text }, waiting?.includes(l) && { color: color.onGold }]}>{label}</Text>
      </Pressable>
    );
  };
  const rows = rowsOf(alphabet);
  return (
    <View style={{ gap: 6, marginTop: "auto", paddingTop: 16 }}>
      {rows.map((row, i) => (
        <View key={row} style={{ flexDirection: "row", gap: 4, justifyContent: "center" }}>
          {i === rows.length - 1 && onEnter ? <Pressable accessibilityRole="button" accessibilityLabel={t("Enter")} disabled={disabled} onPress={onEnter} style={[st.key, st.wide]}><Icon name="keyboard-return" /></Pressable> : null}
          {[...row].map(key)}
          {i === rows.length - 1 && onDelete ? <Pressable accessibilityRole="button" accessibilityLabel={t("Delete")} disabled={disabled} onPress={onDelete} style={[st.key, st.wide]}><Icon name="backspace-outline" /></Pressable> : null}
        </View>
      ))}
    </View>
  );
}
const st = themed(() => ({
  key: { flex: 1, maxWidth: 46, height: 52, borderRadius: 7, backgroundColor: color.key, alignItems: "center", justifyContent: "center" },
  wide: { flex: 1.5, maxWidth: 68 },
  letter: { fontFamily: font.display, fontSize: 19, lineHeight: 26, color: color.ink },
}));
