import { useState } from "react";
import { Pressable, View } from "react-native";
import { bad, good, tap } from "@/lib/haptics";
import { t } from "@/lib/i18n";
import { color, GAMES, type IconName, themed } from "@/lib/theme";
import type { GameProps, Views } from "@/lib/types";
import { Button, Icon, T } from "../ui";

const LIFELINES: { name: string; label: string; icon: IconName }[] = [
  { name: "fifty", label: "50:50", icon: "circle-half-full" }, { name: "hint", label: "Hint", icon: "lightbulb-on-outline" }, { name: "askAi", label: "Ask AI", icon: "chat-question-outline" },
];
const LEVEL: Record<string, string> = { easy: "Easy", medium: "Medium", hard: "Hard", expert: "Expert" };
interface Answered { question: NonNullable<Views["millionaire"]["question"]>; picked: number; answer: number; correct: boolean; explanation: string; number: number }

export function Millionaire({ view, busy, finished, play }: GameProps<"millionaire">) {
  // After an answer the server is already on the next question, so keep this one on screen until the player moves on.
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const q = answered?.question ?? view.question;
  const wrong = view.results.filter((r) => !r).length;
  const number = answered?.number ?? view.number;
  const answer = async (picked: number) => {
    if (!view.question || answered || chosen !== null) return;
    tap();
    setChosen(picked);
    const question = view.question;
    const at = view.number;
    const res = await play({ type: "answer", option: picked });
    setChosen(null);
    if (!res) return;
    const f = res.feedback as { correct: boolean; answer: number; explanation: string };
    (f.correct ? good : bad)();
    setAnswered({ question, picked, number: at, ...f });
  };
  return (
    <View style={{ gap: 14 }}>
      <View style={st.ladder} accessible accessibilityLabel={`${t("Question {n} of {of}", { n: Math.min(number, 10), of: 10 })}. ${t("{n} chances left", { n: view.maxWrong - wrong })}`}>
        {view.ladder.map((xp, i) => {
          const r = view.results[i];
          return (
            <View key={i} style={{ flex: 1, alignItems: "center", gap: 3 }}>
              <View style={[st.rung, { height: 10 + i * 3, backgroundColor: r === true ? color.leaf : r === false ? color.ribbon : i === number - 1 ? color.gold : color.line }]} />
              <T kind="small" maxFontSizeMultiplier={1.1} style={{ fontSize: 11, lineHeight: 14 }}>{xp}</T>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <T kind="small">{q ? `${t("Question {n} of {of}", { n: number, of: 10 })}, ${t(LEVEL[q.difficulty] ?? q.difficulty)}, ${view.ladder[number - 1]} XP` : t("Run finished")}</T>
        <View style={{ flexDirection: "row" }} accessible accessibilityLabel={t("{n} chances left", { n: view.maxWrong - wrong })}>
          {Array.from({ length: view.maxWrong }, (_, i) => <Icon key={i} name={i < view.maxWrong - wrong ? "heart" : "heart-outline"} size={19} tint={color.ribbon} />)}
        </View>
      </View>
      {q ? <T kind="heading" style={{ fontSize: 22, lineHeight: 30 }}>{q.text}</T> : <T>{finished ? t("That's the end of this run.") : ""}</T>}
      <View style={{ gap: 10 }}>
        {q?.options.map((o, i) => {
          const gone = !answered && view.removed.includes(i);
          const right = answered?.answer === i;
          const miss = answered && !answered.correct && answered.picked === i;
          return (
            <Pressable key={i} accessibilityRole="button" disabled={busy || gone || !!answered} accessibilityLabel={`${"ABCD"[i]}. ${gone ? t("Removed") : o}${right ? `, ${t("correct answer")}` : miss ? `, ${t("your answer, incorrect")}` : ""}`} onPress={() => answer(i)}
              style={({ pressed }) => [st.option, gone && { opacity: 0.25 }, pressed && { borderColor: color.ink }, chosen === i && { backgroundColor: color.goldPale, borderColor: color.gold }, right && { backgroundColor: color.leafPale, borderColor: color.leaf }, miss && { backgroundColor: color.ribbonPale, borderColor: color.ribbon }]}>
              <View style={st.letter}><T kind="strong" style={{ color: "#FFFFFF" }}>{"ABCD"[i]}</T></View>
              <T style={{ flex: 1 }}>{gone ? "" : o}</T>
              {right ? <Icon name="check-circle" tint={color.leaf} /> : miss ? <Icon name="close-circle" tint={color.ribbon} /> : null}
            </Pressable>
          );
        })}
      </View>
      {answered ? (
        <View accessibilityLiveRegion="polite" style={{ gap: 12 }}>
          <T><T kind="strong">{answered.correct ? t("Right.") : t("Not quite.")} </T>{answered.explanation}</T>
          {!finished ? <Button label="Next question" onPress={() => setAnswered(null)} /> : null}
        </View>
      ) : q ? (
        <>
          {view.note ? <View style={st.note}><Icon name="lightbulb-on-outline" /><T style={{ flex: 1 }}>{view.note}</T></View> : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            {LIFELINES.map((l) => {
              const used = view.used.includes(l.name);
              return (
                <Pressable key={l.name} accessibilityRole="button" accessibilityState={{ disabled: used || busy }} accessibilityLabel={`${t(l.label)}${used ? `, ${t("used")}` : ""}`} disabled={used || busy} onPress={() => play({ type: "lifeline", name: l.name })} style={[st.life, used && { opacity: 0.35 }]}>
                  <Icon name={l.icon} /><T kind="strong" style={{ fontSize: 15 }}>{t(l.label)}</T>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </View>
  );
}
const st = themed(() => ({
  ladder: { flexDirection: "row", gap: 4, alignItems: "flex-end" },
  rung: { alignSelf: "stretch", borderRadius: 3 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, padding: 10, borderRadius: 12, borderWidth: 2, borderColor: color.line, backgroundColor: color.card },
  letter: { width: 34, height: 34, borderRadius: 8, backgroundColor: GAMES.millionaire.cloth, alignItems: "center", justifyContent: "center" },
  note: { flexDirection: "row", gap: 10, backgroundColor: color.goldPale, borderRadius: 10, padding: 12 },
  life: { flex: 1, minHeight: 58, borderRadius: 12, backgroundColor: color.card, borderWidth: 2, borderColor: color.line, alignItems: "center", justifyContent: "center", paddingVertical: 6 },
}));
