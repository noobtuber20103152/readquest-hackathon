import { useEffect } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { color, font } from "@/lib/theme";
import type { Mark } from "@/lib/types";
import { Icon } from "../ui";

const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
export const MARKS: Record<Mark, { back: string; text: string; word: string }> = {
  correct: { back: color.leaf, text: "#FFFFFF", word: "right place" },
  present: { back: color.gold, text: color.ink, word: "wrong place" },
  absent: { back: "#6B7891", text: "#FFFFFF", word: "not in the word" },
};
export function Keyboard({ onLetter, onDelete, onEnter, marks = {}, used, disabled }: {
  onLetter: (l: string) => void; onDelete?: () => void; onEnter?: () => void; marks?: Partial<Record<string, Mark>>; used?: boolean; disabled?: boolean;
}) {
  useEffect(() => {
    if (Platform.OS !== "web" || disabled) return;
    const listen = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[a-z]$/i.test(e.key)) onLetter(e.key.toUpperCase());
      else if (e.key === "Backspace") onDelete?.();
      else if (e.key === "Enter") onEnter?.();
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  });
  const key = (l: string) => {
    const m = marks[l];
    return (
      <Pressable key={l} accessibilityRole="button" accessibilityLabel={m ? `${l}, ${MARKS[m].word}` : l} disabled={disabled || (used && !!m)} onPress={() => onLetter(l)}
        style={({ pressed }) => [st.key, m && { backgroundColor: MARKS[m].back }, m === "absent" && { opacity: 0.55 }, pressed && { opacity: 0.5 }]}>
        <Text maxFontSizeMultiplier={1.1} style={[st.letter, m && { color: MARKS[m].text }]}>{l}</Text>
      </Pressable>
    );
  };
  return (
    <View style={{ gap: 6, marginTop: "auto", paddingTop: 16 }}>
      {ROWS.map((row, i) => (
        <View key={row} style={{ flexDirection: "row", gap: 4, justifyContent: "center" }}>
          {i === 2 && onEnter ? <Pressable accessibilityRole="button" accessibilityLabel="Enter" disabled={disabled} onPress={onEnter} style={[st.key, st.wide]}><Icon name="keyboard-return" /></Pressable> : null}
          {[...row].map(key)}
          {i === 2 && onDelete ? <Pressable accessibilityRole="button" accessibilityLabel="Delete" disabled={disabled} onPress={onDelete} style={[st.key, st.wide]}><Icon name="backspace-outline" /></Pressable> : null}
        </View>
      ))}
    </View>
  );
}
const st = StyleSheet.create({
  key: { flex: 1, maxWidth: 46, height: 52, borderRadius: 7, backgroundColor: "#D5E3EA", alignItems: "center", justifyContent: "center" },
  wide: { flex: 1.5, maxWidth: 68 },
  letter: { fontFamily: font.display, fontSize: 19, lineHeight: 26, color: color.ink },
});
