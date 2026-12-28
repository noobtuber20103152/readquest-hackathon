import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Bar, Button, Icon, Notice, Pending, Screen, T } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { bad, good, tap } from "@/lib/haptics";
import { t } from "@/lib/i18n";
import { refreshProgress } from "@/lib/queries";
import { celebrate } from "@/lib/sound";
import { color, font, themed } from "@/lib/theme";
import type { RevisionResult, RevisionRound } from "@/lib/types";

/** Five quick questions about the ideas the reader keeps missing. */
export default function Revise() {
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const start = useMutation({ mutationFn: () => api<RevisionRound>("POST", "/revision") });
  const { mutate: begin } = start;
  useEffect(() => begin(), [begin]);
  const answer = useMutation({
    mutationFn: (option: number) => api<RevisionResult>("POST", `/revision/${start.data!.id}`, { index: at, option }),
    onSuccess(r) {
      (r.correct ? good : bad)();
      if (r.finished) refreshProgress();
    },
    onError: () => setPicked(null),
  });
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const round = start.data;
  if (!round) return <Screen back title="Revise"><Pending error={start.error} retry={() => begin()} /></Screen>;
  const result = answer.data;
  if (over && result) {
    return (
      <Screen back>
        <View style={{ alignItems: "center", paddingTop: 40 }}>
          <View style={st.medal}><T style={{ fontFamily: font.heavy, fontSize: 52, lineHeight: 70, color: color.onGold }}>{result.right}/{result.total}</T></View>
          <T kind="title" style={{ textAlign: "center" }}>{result.right === result.total ? t("You remembered them all") : t("Good revision")}</T>
          <T style={{ textAlign: "center", marginBottom: 24 }}>{t("You earned {n} XP. Ideas you still miss will come back here.", { n: result.xpEarned })}</T>
        </View>
        <Button label="Done" onPress={leave} />
      </Screen>
    );
  }
  const q = round.questions[at];
  const next = () => {
    if (at + 1 === round.questions.length) {
      celebrate(result?.right === result?.total ? "perfect" : "win");
      return setOver(true);
    }
    setAt(at + 1);
    setPicked(null);
    answer.reset();
  };
  return (
    <Screen back title="Revise">
      <Bar label="Questions answered" value={((at + (result ? 1 : 0)) / round.questions.length) * 100} tint={color.gold} />
      <T kind="small" style={{ marginTop: 6, marginBottom: 18 }}>{t("Question {n} of {of}", { n: at + 1, of: round.questions.length })}, {q.chapterTitle}</T>
      {answer.error ? <Notice>{messageOf(answer.error)}</Notice> : null}
      <T kind="heading" style={{ marginBottom: 16 }}>{q.question}</T>
      <View style={{ gap: 10 }}>
        {q.options.map((o, i) => {
          const right = result?.answer === i;
          const miss = !!result && picked === i && !right;
          return (
            <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: picked === i, disabled: picked !== null }} accessibilityLabel={`${o}${right ? `, ${t("correct answer")}` : miss ? `, ${t("your answer, incorrect")}` : ""}`} disabled={picked !== null}
              onPress={() => { tap(); setPicked(i); answer.mutate(i); }}
              style={[st.option, picked === i && !result && { borderColor: color.gold, backgroundColor: color.goldPale }, right && { borderColor: color.leaf, backgroundColor: color.leafPale }, miss && { borderColor: color.ribbon }]}>
              <T style={{ flex: 1 }}>{o}</T>
              {right ? <Icon name="check-circle" tint={color.leaf} /> : miss ? <Icon name="close-circle" tint={color.ribbon} /> : null}
            </Pressable>
          );
        })}
      </View>
      {result ? (
        <View accessibilityLiveRegion="polite" style={{ marginTop: 18, gap: 10 }}>
          <T><T kind="strong">{result.correct ? t("Right.") : t("Not quite.")}</T> {result.explanation}</T>
          <Button label={at + 1 === round.questions.length ? "See how you did" : "Next question"} onPress={next} />
          {!result.correct ? <Button kind="quiet" icon="book-open-variant" label="See it in the chapter" onPress={() => router.push({ pathname: "/read/[id]", params: { id: q.chapterId, prompt: q.question, answer: q.options[result.answer] } })} /> : null}
        </View>
      ) : null}
    </Screen>
  );
}
const st = themed(() => ({
  option: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 58, borderRadius: 12, borderWidth: 2, borderColor: color.line, backgroundColor: color.card, paddingHorizontal: 16, paddingVertical: 10 },
  medal: { width: 150, height: 150, borderRadius: 75, backgroundColor: color.gold, alignItems: "center", justifyContent: "center", marginBottom: 20 },
}));
