import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { LEVEL, useBand } from "@/lib/band";
import { bad, good, tap } from "@/lib/haptics";
import { t } from "@/lib/i18n";
import { useMic, type Recording } from "@/lib/mic";
import { color, font, themed } from "@/lib/theme";
import type { GameProps } from "@/lib/types";
import { useAnswer } from "@/lib/use-answer";
import { Button, Notice, T } from "../ui";
import { Choice, Countdown, Lyrics, MicButton, Ready, Stage, Verdict } from "./stage";

const nice = (w: string) => w[0] + w.slice(1).toLowerCase();
type Phase = "ready" | "voice" | "answer" | "checking" | "shown" | "encore";
interface Last { correct: boolean; word: string; heard?: string }

/** The voice raps a couplet and stops before its last word. The player supplies it, by tapping or out loud, before the beat moves on. */
export function ConceptRap({ view, finished, play, gameId, sessionId }: GameProps<"rap">) {
  const [phase, setPhase] = useState<Phase>("ready");
  const [mode, setMode] = useState<"tap" | "speak">("tap");
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [at, setAt] = useState(view.current);
  const [last, setLast] = useState<Last | null>(null);
  const [retry, setRetry] = useState<string | null>(null);
  const band = useBand("rap", gameId, sessionId, useCallback(() => setPhase("ready"), []));
  const { ask, give } = useAnswer<{ type: "pick"; option: number }>();
  const mic = useMic();
  const settling = useRef(false);
  useEffect(() => {
    // Giving up stops the music at once. A last answer is shown first.
    if (finished && !settling.current) band.stop();
  }, [finished, band]);

  // Two bars to answer, so the next couplet still lands on the beat.
  const time = (8 * 60_000) / band.bpm;
  const begin = async () => {
    setProblem(null);
    let speak = mode === "speak";
    if (speak && !(await mic.allow())) {
      speak = false;
      setMode("tap");
      setProblem("ReadQuest can't use the microphone, so tap the words instead. You can allow it in your phone's settings.");
    }
    await band.start(async () => {
      for (let i = view.current; i < view.total; i++) {
        const bar = view.bars[i];
        setAt(i);
        setLast(null);
        setRetry(null);
        setPhase("voice");
        settling.current = false;
        if (i + 1 < view.total) band.prepare(String(i)).then(() => band.prepare(String(i + 1)));
        await band.say(String(i), `${bar.setup} ${bar.punch}`);
        band.effect("drop");
        for (;;) {
          setPhase("answer");
          settling.current = false;
          let move: { type: "pick"; option: number } | Recording | null;
          if (speak) {
            band.level(LEVEL.mic);
            setListening(true);
            let tapped = false;
            const stopped = band.stopper();
            const picked = ask(time).then((p) => ((tapped = !!p), p));
            const said = await band.until(mic.listen(time, () => tapped || stopped()));
            setListening(false);
            // A tap wins over speech, and either one ends the wait.
            move = tapped ? await band.until(picked) : said;
            band.level(LEVEL.answer);
          } else move = await band.until(ask(time));
          setPhase("checking");
          settling.current = true;
          const res = await band.until(play({ ...(move ?? { type: "miss" }) }));
          if (!res) {
            // If listening failed, carry on with taps. If the network did, stop and let the player continue later.
            if (!speak || move?.type !== "say") return setPhase("ready");
            speak = false;
            setMode("tap");
            continue;
          }
          const f = res.feedback as unknown as Last & { retry?: boolean };
          if (f.retry) {
            setRetry(f.heard ?? "");
            continue;
          }
          setRetry(null);
          setLast(f);
          setPhase("shown");
          band.effect(f.correct ? "right" : "wrong");
          (f.correct ? good : bad)();
          break;
        }
        await band.wait(1900);
      }
    }, { recording: speak });
    settling.current = false;
    setPhase("ready");
  };
  const encore = async () => {
    setPhase("encore");
    await band.start(() => band.say("full", view.bars.map((b) => `${b.setup}, ${b.punch} ${b.word}`).join(" ")));
    setPhase("ready");
  };

  if (finished && phase !== "checking" && phase !== "shown") {
    return (
      <View style={{ gap: 16 }}>
        <Stage>
          <T kind="heading" style={{ color: "#FFFFFF" }}>{view.title}</T>
          {view.bars.map((b, i) => (
            <Text key={i} style={st.verse}>{b.setup},{"\n"}{b.punch} <Text style={{ color: b.correct ? color.gold : "#FF9DB3" }}>{b.word ? nice(b.word) : ""}</Text></Text>
          ))}
        </Stage>
        <Button kind="plain" icon={phase === "encore" ? "stop" : "music-note"} label={phase === "encore" ? "Stop" : "Hear the whole rap"} onPress={phase === "encore" ? () => { band.stop(); setPhase("ready"); } : encore} />
      </View>
    );
  }
  if (phase === "ready") {
    return (
      <Ready icon="microphone-variant" title={view.title} resume={view.current > 0} onStart={begin}
        steps={["Listen to each rhyme over the beat.", "It stops before the last word. Fill it in before the beat moves on.", t("Get {n} of {of} right to win.", { n: view.total - 1, of: view.total })]}>
        {problem ? <Notice>{problem}</Notice> : null}
        <Choice label="Answer by" value={mode} onChange={setMode} options={[{ value: "tap", label: "Tapping", icon: "gesture-tap" }, { value: "speak", label: "Speaking", icon: "microphone" }]} />
      </Ready>
    );
  }
  const bar = view.bars[at];
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", gap: 6 }} accessible accessibilityLabel={t("Rhyme {n} of {of}", { n: at + 1, of: view.total })}>
        {view.bars.map((b, i) => <View key={i} style={[st.dot, { backgroundColor: b.correct === true ? color.leaf : b.correct === false ? color.ribbon : i === at ? color.gold : color.line }]} />)}
      </View>
      {problem ? <Notice>{problem}</Notice> : null}
      <Stage>
        <Lyrics band={band} text={`${bar.setup},\n${bar.punch}`} live={phase === "voice"}>
          <Text style={[st.blank, last && { color: last.correct ? "#8FE3BC" : "#FF9DB3" }]}>{last ? nice(last.word) : " ? "}</Text>
        </Lyrics>
      </Stage>
      <View style={{ minHeight: 8 }}>{phase === "answer" ? <Countdown key={`${at}-${retry}`} ms={time} /> : null}</View>
      <View style={st.options}>
        {bar.options.map((o, i) => {
          const right = last?.word === o;
          return (
            <Pressable key={o} accessibilityRole="button" accessibilityLabel={nice(o)} disabled={phase !== "answer"} onPress={() => { tap(); give({ type: "pick", option: i }); }}
              style={({ pressed }) => [st.option, phase === "voice" && { opacity: 0.55 }, pressed && { borderColor: color.ink }, right && { backgroundColor: color.leafPale, borderColor: color.leaf }]}>
              <T kind="heading" maxFontSizeMultiplier={1.2}>{nice(o)}</T>
            </Pressable>
          );
        })}
      </View>
      {last ? <Verdict tone={last.correct ? "good" : "bad"} title={last.correct ? "On the beat!" : t("It was: {word}", { word: nice(last.word) })}>{last.heard ? t("I heard “{words}”.", { words: last.heard }) : null}</Verdict>
        : retry !== null ? <Verdict tone="wait" title="One more go">{retry ? t("I heard “{words}”.", { words: retry }) : t("I didn't catch that.")}</Verdict>
        : phase === "checking" ? <Verdict tone="wait" title="Checking" /> : null}
      {listening ? <MicButton level={mic.level} onPress={mic.done} /> : null}
    </View>
  );
}
const st = themed(() => ({
  dot: { flex: 1, height: 8, borderRadius: 4 },
  blank: { color: "#FFFFFF", textDecorationLine: "underline" },
  verse: { fontFamily: font.strong, fontSize: 16, lineHeight: 24, color: "#FFFFFF", textAlign: "center" },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  option: { flexGrow: 1, flexBasis: "45%", minHeight: 62, borderRadius: 14, borderWidth: 2, borderColor: color.line, backgroundColor: color.card, alignItems: "center", justifyContent: "center" },
}));
