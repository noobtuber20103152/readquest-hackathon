import { useState } from "react";
import { Text, View } from "react-native";
import { bad, good, tap } from "@/lib/haptics";
import { fit, showWord } from "@/lib/letters";
import { t } from "@/lib/i18n";
import { color, font, themed } from "@/lib/theme";
import type { GameProps, Mark } from "@/lib/types";
import { Button, T } from "../ui";
import { Keyboard, markOf } from "./keyboard";

export function Wordle({ view, busy, finished, play }: GameProps<"wordle">) {
  const [word, setWord] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const show = (l: string) => showWord(l, view.alphabet);
  const marks: Partial<Record<string, Mark>> = {};
  const rank = { absent: 0, present: 1, correct: 2 };
  for (const g of view.guesses) [...g.word].forEach((l, i) => { if (!marks[l] || rank[g.marks[i]] > rank[marks[l]!]) marks[l] = g.marks[i]; });
  const enter = async () => {
    if (word.length !== view.length || sent) return;
    // The guess moves up to its row at once, and its marks follow.
    tap();
    setSent(word);
    setWord("");
    const res = await play({ type: "guess", word });
    setSent(null);
    if (!res) return setWord((w) => w || word);
    if (res.finished) (res.feedback.correct ? good : bad)();
  };
  return (
    <View style={{ flex: 1 }}>
      <T style={{ textAlign: "center", marginBottom: 14 }}>{view.definition}.</T>
      <View style={{ gap: 6, alignSelf: "center" }}>
        {Array.from({ length: view.tries }, (_, r) => {
          const g = view.guesses[r];
          const at = r - view.guesses.length;
          const waiting = sent !== null && at === 0;
          const typing = finished ? "" : waiting ? sent : at === (sent === null ? 0 : 1) ? word : "";
          return (
            <View key={r} style={{ flexDirection: "row", gap: 6 }} accessible accessibilityLabel={g ? `${t("Guess {n}", { n: r + 1 })}: ${[...g.word].map((l, i) => `${show(l)} ${markOf(g.marks[i]).word}`).join(", ")}` : typing ? t("Typing {word}", { word: show(typing) }) : t("Guess {n}, empty", { n: r + 1 })}>
              {Array.from({ length: view.length }, (_, c) => {
                const m = g?.marks[c];
                const letter = show(g?.word[c] ?? typing[c] ?? "");
                return (
                  <View key={c} style={[st.cell, typing[c] && { borderColor: color.ink }, waiting && { backgroundColor: color.goldPale }, m && { backgroundColor: markOf(m).back, borderColor: markOf(m).back }]}>
                    <Text maxFontSizeMultiplier={1.1} style={[st.letter, { fontSize: 28 * fit(letter) }, m && { color: markOf(m).text }]}>{letter}</Text>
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
        {view.answer ? <T kind="heading">{t("The word was {word}", { word: show(view.answer) })}</T> : view.hint ? <T style={{ textAlign: "center" }}>{view.hint}.</T> : <Button kind="quiet" icon="lightbulb-on-outline" label="Another hint" disabled={busy} onPress={() => play({ type: "hint" })} />}
      </View>
      {!finished ? <Keyboard alphabet={view.alphabet} marks={marks} onLetter={(l) => { tap(); setWord((w) => (w.length < view.length ? w + l : w)); }} onDelete={() => setWord((w) => w.slice(0, -1))} onEnter={enter} /> : null}
    </View>
  );
}
const st = themed(() => ({
  cell: { width: 54, height: 54, borderWidth: 2, borderColor: color.line, borderRadius: 8, backgroundColor: color.card, alignItems: "center", justifyContent: "center" },
  letter: { fontFamily: font.heavy, fontSize: 28, lineHeight: 38, color: color.ink },
  bar: { position: "absolute", bottom: 5, width: 20, height: 3, borderRadius: 2, backgroundColor: color.onLeaf },
  dot: { position: "absolute", bottom: 4, width: 6, height: 6, borderRadius: 3, backgroundColor: color.onGold },
}));
