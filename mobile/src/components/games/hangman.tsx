import { StyleSheet, Text, View } from "react-native";
import { bad, good } from "@/lib/haptics";
import { fit, showWord } from "@/lib/letters";
import { color, font } from "@/lib/theme";
import type { GameProps, Mark } from "@/lib/types";
import { Button, T } from "../ui";
import { Keyboard } from "./keyboard";

/** Attempts are pages left in the book: each wrong letter tears one out. */
export function Hangman({ view, busy, finished, play }: GameProps<"hangman">) {
  const marks: Partial<Record<string, Mark>> = {};
  view.right.forEach((l) => (marks[l] = "correct"));
  view.wrong.forEach((l) => (marks[l] = "absent"));
  const guess = async (letter: string) => {
    if (marks[letter]) return;
    const res = await play({ type: "letter", letter });
    if (res) (res.feedback.correct ? good : bad)();
  };
  const n = view.slots.length;
  const show = (l: string) => showWord(l, view.alphabet);
  return (
    <View style={{ flex: 1 }}>
      <View style={st.pages} accessible accessibilityLabel={`${view.attemptsLeft} wrong guesses left`}>
        {Array.from({ length: view.maxAttempts }, (_, i) => {
          const torn = i >= view.attemptsLeft;
          return <View key={i} style={[st.leaf, torn && { backgroundColor: "transparent", borderStyle: "dashed", transform: [{ rotate: `${(i % 2 ? 1 : -1) * 9}deg` }, { translateY: 8 }] }]}>{torn ? null : <><View style={st.line} /><View style={st.line} /><View style={[st.line, { width: "50%" }]} /></>}</View>;
        })}
      </View>
      <T kind="small" style={{ textAlign: "center", marginBottom: 14 }}>{view.attemptsLeft === 1 ? "1 page left" : `${view.attemptsLeft} pages left`}</T>
      <T style={{ textAlign: "center", marginBottom: 20 }}>{view.definition}.</T>
      <View style={{ flexDirection: "row", gap: 5, justifyContent: "center" }} accessible accessibilityLabel={`Word: ${view.slots.map((l) => (l ? show(l) : "blank")).join(", ")}`}>
        {view.slots.map((l, i) => {
          const letter = show(l ?? view.answer?.[i] ?? " ");
          return <View key={i} style={[st.slot, { maxWidth: n > 8 ? 30 : view.alphabet ? 56 : 40 }]}><Text maxFontSizeMultiplier={1.1} style={[st.letter, { fontSize: (n > 8 ? 24 : 30) * fit(letter) }, !l && { color: color.ribbon }]}>{letter}</Text></View>;
        })}
      </View>
      <View style={{ minHeight: 56, marginTop: 14, alignItems: "center", justifyContent: "center" }}>
        {view.clue ? <T style={{ textAlign: "center" }}>{view.clue}.</T> : view.hintAvailable && !finished ? <Button kind="quiet" icon="lightbulb-on-outline" label="Reveal a letter" disabled={busy} onPress={() => play({ type: "hint" })} /> : null}
      </View>
      {!finished ? <Keyboard alphabet={view.alphabet} used marks={marks} disabled={busy} onLetter={guess} /> : null}
    </View>
  );
}
const st = StyleSheet.create({
  pages: { flexDirection: "row", gap: 7, justifyContent: "center", marginTop: 8, marginBottom: 14 },
  leaf: { width: 36, height: 48, borderRadius: 3, borderTopRightRadius: 10, backgroundColor: color.card, borderWidth: 2, borderColor: "#B9CBD6", padding: 6, gap: 6, justifyContent: "center" },
  line: { height: 3, borderRadius: 2, backgroundColor: "#B9CBD6" },
  slot: { flex: 1, height: 50, borderBottomWidth: 4, borderBottomColor: color.ink, alignItems: "center", justifyContent: "center" },
  letter: { fontFamily: font.heavy, lineHeight: 42, color: color.ink },
});
