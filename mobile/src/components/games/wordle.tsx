import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { bad, good, tap } from "@/lib/haptics";
import { fit, showWord } from "@/lib/letters";
import { color, font } from "@/lib/theme";
import type { GameProps, Mark } from "@/lib/types";
import { Button, T } from "../ui";
import { Keyboard, MARKS } from "./keyboard";

export function Wordle({ view, busy, finished, play }: GameProps<"wordle">) {
  const [word, setWord] = useState("");
  const show = (l: string) => showWord(l, view.alphabet);
  const marks: Partial<Record<string, Mark>> = {};
  const rank = { absent: 0, present: 1, correct: 2 };
  for (const g of view.guesses) [...g.word].forEach((l, i) => { if (!marks[l] || rank[g.marks[i]] > rank[marks[l]!]) marks[l] = g.marks[i]; });
  const enter = async () => {
    if (word.length !== view.length || busy) return;
    const res = await play({ type: "guess", word });
    if (!res) return;
    setWord("");
    if (res.finished) (res.feedback.correct ? good : bad)();
  };
  return (
    <View style={{ flex: 1 }}>
      <T style={{ textAlign: "center", marginBottom: 14 }}>{view.definition}.</T>
      <View style={{ gap: 6, alignSelf: "center" }}>
        {Array.from({ length: view.tries }, (_, r) => {
          const g = view.guesses[r];
          const typing = r === view.guesses.length && !finished ? word : "";
          return (
            <View key={r} style={{ flexDirection: "row", gap: 6 }} accessible accessibilityLabel={g ? `Guess ${r + 1}: ${[...g.word].map((l, i) => `${show(l)} ${MARKS[g.marks[i]].word}`).join(", ")}` : typing ? `Typing ${show(typing)}` : `Guess ${r + 1}, empty`}>
              {Array.from({ length: view.length }, (_, c) => {
                const m = g?.marks[c];
                const letter = show(g?.word[c] ?? typing[c] ?? "");
                return (
                  <View key={c} style={[st.cell, typing[c] && { borderColor: color.ink }, m && { backgroundColor: MARKS[m].back, borderColor: MARKS[m].back }]}>
                    <Text maxFontSizeMultiplier={1.1} style={[st.letter, { fontSize: 28 * fit(letter) }, m && { color: MARKS[m].text }]}>{letter}</Text>
                    {/* Shape as well as colour, so the marks work without seeing colour. */}
                    {m === "correct" ? <View style={st.bar} /> : m === "present" ? <View style={st.dot} /> : null}
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>
      <View style={{ minHeight: 50, marginTop: 10, alignItems: "center", justifyContent: "center" }}>
        {view.answer ? <T kind="heading">The word was {show(view.answer)}</T> : view.hint ? <T style={{ textAlign: "center" }}>{view.hint}.</T> : <Button kind="quiet" icon="lightbulb-on-outline" label="Another hint" disabled={busy} onPress={() => play({ type: "hint" })} />}
      </View>
      {!finished ? <Keyboard alphabet={view.alphabet} marks={marks} disabled={busy} onLetter={(l) => { tap(); setWord((w) => (w.length < view.length ? w + l : w)); }} onDelete={() => setWord((w) => w.slice(0, -1))} onEnter={enter} /> : null}
    </View>
  );
}
const st = StyleSheet.create({
  cell: { width: 54, height: 54, borderWidth: 2, borderColor: color.line, borderRadius: 8, backgroundColor: color.card, alignItems: "center", justifyContent: "center" },
  letter: { fontFamily: font.heavy, fontSize: 28, lineHeight: 38, color: color.ink },
  bar: { position: "absolute", bottom: 5, width: 20, height: 3, borderRadius: 2, backgroundColor: "#FFFFFF" },
  dot: { position: "absolute", bottom: 4, width: 6, height: 6, borderRadius: 3, backgroundColor: color.ink },
});
