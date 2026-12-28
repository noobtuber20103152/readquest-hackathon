import { useState } from "react";
import { Pressable, View } from "react-native";
import { bad, good, tap } from "@/lib/haptics";
import { t } from "@/lib/i18n";
import { color, themed } from "@/lib/theme";
import type { GameProps, Group } from "@/lib/types";
import { Button, Icon, T } from "../ui";

const LEVELS = ["#FFE08A", "#A9DDBE", "#A9D3F0", "#D4BDF0"];
const NAMES = ["Easiest", "Easy", "Tricky", "Hardest"];

export function Connections({ view, busy, finished, play }: GameProps<"connections">) {
  const [picked, setPicked] = useState<string[]>([]);
  const [shown, setShown] = useState(view.words);
  const [close, setClose] = useState(false);
  const words = [...shown.filter((w) => view.words.includes(w)), ...view.words.filter((w) => !shown.includes(w))];
  const toggle = (w: string) => {
    tap();
    setClose(false);
    setPicked((p) => (p.includes(w) ? p.filter((x) => x !== w) : p.length < 4 ? [...p, w] : p));
  };
  const submit = async () => {
    const res = await play({ type: "group", words: picked });
    if (!res) return;
    (res.feedback.correct ? good : bad)();
    if (res.feedback.correct) setPicked([]);
    setClose(!!res.feedback.oneAway);
  };
  return (
    <View style={{ gap: 8 }}>
      <T style={{ textAlign: "center", marginBottom: 6 }}>{t("Find four groups of four that belong together.")}</T>
      {view.found.map((g) => <Solved key={g.category} group={g} />)}
      {view.missed.map((g) => <Solved key={g.category} group={g} missed />)}
      <View style={st.grid}>
        {words.map((w) => {
          const on = picked.includes(w);
          return (
            <Pressable key={w} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => toggle(w)} style={st.slot}>
              <View style={[st.tile, on && { backgroundColor: color.ink, borderColor: color.ink }]}>
                <T kind="strong" maxFontSizeMultiplier={1.1} adjustsFontSizeToFit numberOfLines={w.includes(" ") ? 2 : 1} style={{ fontSize: w.length > 9 ? 12.5 : 15, lineHeight: 18, textAlign: "center", color: on ? color.onInk : color.ink }}>{w}</T>
              </View>
            </Pressable>
          );
        })}
      </View>
      {!finished ? (
        <>
          <View accessibilityLiveRegion="polite" style={{ minHeight: 24 }}>{close ? <T kind="strong" style={{ textAlign: "center" }}>{t("One away")}</T> : null}</View>
          <View accessible accessibilityLabel={t("{n} mistakes left", { n: view.mistakesLeft })} style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
            <T>{t("Mistakes left")}</T>{Array.from({ length: 4 }, (_, i) => <Icon key={i} size={18} tint={color.ribbon} name={i < view.mistakesLeft ? "circle" : "circle-outline"} />)}
          </View>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
            <Button kind="plain" label="Shuffle" onPress={() => setShown([...words].sort(() => Math.random() - 0.5))} style={{ flex: 1, paddingHorizontal: 8 }} />
            <Button kind="plain" label="Clear" disabled={!picked.length} onPress={() => setPicked([])} style={{ flex: 1, paddingHorizontal: 8 }} />
          </View>
          <Button label="Check group" busy={busy} disabled={picked.length !== 4} onPress={submit} />
        </>
      ) : null}
    </View>
  );
}
const Solved = ({ group: g, missed }: { group: Group; missed?: boolean }) => (
  <View accessible style={[st.solved, { backgroundColor: LEVELS[g.level - 1] }, missed && { borderWidth: 2, borderStyle: "dashed", borderColor: color.soft }]}>
    <T kind="strong" style={{ textAlign: "center", color: color.onGold }}>{g.category}</T>
    <T style={{ textAlign: "center", color: color.onGold }}>{g.words.join(", ")}</T>
    <T kind="small" style={{ textAlign: "center", color: color.onGold }}>{t(NAMES[g.level - 1])}{missed ? `, ${t("missed")}` : ""}. {g.explanation}</T>
  </View>
);
const st = themed(() => ({
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -3 },
  slot: { width: "25%", padding: 3 },
  tile: { height: 70, borderRadius: 9, borderWidth: 2, borderColor: color.line, backgroundColor: color.card, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  solved: { borderRadius: 10, padding: 12 },
}));
