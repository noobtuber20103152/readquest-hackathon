import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useBand } from "@/lib/band";
import { bad, good } from "@/lib/haptics";
import { t } from "@/lib/i18n";
import { color, font, themed } from "@/lib/theme";
import type { GameProps, Views } from "@/lib/types";
import { Icon, T } from "../ui";
import { Chances, Lyrics, Ready, Stage, Streak, Verdict } from "./stage";

type Phase = "ready" | "voice" | "last";
interface Judged { correct: boolean; truth: string | null; streak: number }
/** People react a moment late, so a buzz just after a line starts counts for the line before it. */
const LATE_MS = 900;
const LAST_CHANCE_MS = 3000;

/** A story from the chapter with three lies in it, spoken over a score with the words in time. Buzz when one goes by. */
export function SpotTheLie({ view, finished, play, gameId, sessionId }: GameProps<"spotlie">) {
  const [phase, setPhase] = useState<Phase>("ready");
  const [at, setAt] = useState(0);
  const [judged, setJudged] = useState<Judged | "checking" | null>(null);
  const place = useRef({ line: 0, since: 0 });
  const judging = useRef(false);
  const marks = useRef(view.lines.map((l) => l.mark));
  const band = useBand("spotlie", gameId, sessionId, useCallback(() => setPhase("ready"), []));
  useEffect(() => {
    // Giving up stops the story at once. A last buzz is judged on screen first.
    if (finished && !judging.current) band.stop();
  }, [finished, band]);

  const started = at > 0 || view.lines.some((l) => l.mark);
  const begin = async () => {
    // Someone coming back to a saved game goes on after the last line they buzzed.
    const from = Math.min(view.lines.length - 1, Math.max(at, view.lines.findLastIndex((l) => l.mark) + 1));
    judging.current = false;
    setJudged(null);
    await band.start(async () => {
      for (let i = from; i < view.lines.length; i++) {
        setAt(i);
        setPhase("voice");
        if (i + 1 < view.lines.length) band.prepare(String(i)).then(() => band.prepare(String(i + 1)));
        await band.until(band.prepare(String(i)));
        place.current = { line: i, since: Date.now() };
        await band.say(String(i), view.lines[i].text, { every: 1 });
        while (judging.current) await band.wait(100);
      }
      setPhase("last");
      await band.wait(LAST_CHANCE_MS);
      while (judging.current) await band.wait(100);
      if (!(await band.until(play({ type: "finish" })))) setPhase("ready");
    });
  };
  const buzz = async () => {
    if (judging.current) return;
    const { line, since } = place.current;
    const late = line > 0 && phase === "voice" && Date.now() - since < LATE_MS && !marks.current[line - 1];
    const target = late ? line - 1 : line;
    if (marks.current[target]) return;
    judging.current = true;
    band.hold(true);
    band.effect("buzz");
    setJudged("checking");
    const res = await play({ type: "buzz", line: target });
    if (res) {
      marks.current = (res.view as Views["spotlie"]).lines.map((l) => l.mark);
      const f = res.feedback as unknown as Judged;
      setJudged(f);
      band.effect(f.correct ? "right" : "wrong");
      (f.correct ? good : bad)();
      await new Promise((r) => setTimeout(r, f.correct ? 2600 : 1400));
    }
    setJudged(null);
    judging.current = false;
    if (res?.finished) band.stop();
    else band.hold(false);
  };

  if (finished && !judged) {
    return (
      <View style={{ gap: 14 }}>
        <T kind="heading" style={{ textAlign: "center" }}>{t("You caught {n} of {of} lies", { n: view.caught, of: view.lies })}</T>
        <Stage>
          {view.lines.map((l, i) => (
            <View key={i} style={{ alignSelf: "stretch" }}>
              <Text style={[st.past, { color: l.truth ? "#FF9DB3" : "#FFFFFF" }, l.truth && { textDecorationLine: "line-through" }]}>{l.text}</Text>
              {l.truth ? <Text style={[st.past, { color: color.gold }]}>{l.mark === "caught" ? t("Caught.") : t("Missed.")} {l.truth}</Text> : null}
            </View>
          ))}
        </Stage>
      </View>
    );
  }
  if (phase === "ready") {
    return (
      <Ready icon="alarm-light-outline" title={view.title} resume={started} onStart={begin}
        steps={[t("Listen to the story of this chapter. {n} of its lines are lies.", { n: view.lies }), "Hit the buzzer the moment you hear one.", "Catch lies in a row for a bigger bonus. Three wrong buzzes end the game."]} />
    );
  }
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <T kind="small">{t("{n} of {of} lies caught", { n: view.caught, of: view.lies })}</T>
        <Streak count={view.streak} />
        <Chances left={view.chancesLeft} of={3} />
      </View>
      <Stage>
        <View style={st.scroll}>
          {view.lines.slice(Math.max(0, at - 3), at).map((l, i, shown) => (
            <Text key={at - shown.length + i} style={[st.past, { opacity: 0.45 + 0.15 * i, color: l.mark === "caught" ? "#FF9DB3" : "#FFFFFF" }, l.mark === "caught" && { textDecorationLine: "line-through" }]}>{l.text}</Text>
          ))}
          <Lyrics key={at} band={band} text={view.lines[at].text} live={phase === "voice"} size={24} />
        </View>
      </Stage>
      <View style={{ minHeight: 60 }}>
        {judged === "checking" ? <Verdict tone="wait" title="Checking" /> : judged ? <Verdict tone={judged.correct ? "good" : "bad"} title={judged.correct ? "Caught it!" : "That one was true"}>{judged.truth}</Verdict>
          : phase === "last" ? <T kind="strong" style={{ textAlign: "center" }}>{t("Last chance to buzz")}</T> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t("Buzz: that's a lie")} accessibilityState={{ disabled: !!judged }} disabled={!!judged} onPressIn={buzz} onAccessibilityTap={buzz}
        style={({ pressed }) => [st.buzzer, pressed && { transform: [{ translateY: 6 }], borderBottomWidth: 4 }, !!judged && { opacity: 0.5 }]}>
        <Icon name="alarm-light" size={44} tint="#FFFFFF" /><T kind="heading" style={{ color: "#FFFFFF" }}>{t("That's a lie!")}</T>
      </Pressable>
    </View>
  );
}
const st = themed(() => ({
  scroll: { alignSelf: "stretch", minHeight: 240, justifyContent: "flex-end", gap: 10 },
  past: { fontFamily: font.strong, fontSize: 16, lineHeight: 23, textAlign: "center" },
  buzzer: { alignSelf: "center", width: 176, height: 176, borderRadius: 88, backgroundColor: color.ribbon, borderBottomWidth: 10, borderBottomColor: "#A3123A", alignItems: "center", justifyContent: "center", gap: 2 },
}));
