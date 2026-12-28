import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { LEVEL, useBand } from "@/lib/band";
import { bad, good } from "@/lib/haptics";
import { t } from "@/lib/i18n";
import { useMic, type Recording } from "@/lib/mic";
import { color, themed } from "@/lib/theme";
import type { GameProps, Views } from "@/lib/types";
import { useAnswer } from "@/lib/use-answer";
import { Button, Field, Notice, T } from "../ui";
import { Chances, Choice, Countdown, Lyrics, MicButton, Ready, Stage, Streak, Verdict } from "./stage";

type Phase = "ready" | "voice" | "answer" | "checking" | "shown";
type Typed = { type: "say"; heard: string } | { type: "hint" } | { type: "miss" };
interface Last { correct: boolean; answer: string; streak: number; heard?: string }
const SPEAK_MS = 8000;
const TYPE_MS = 20_000;
/** Each right answer in a row speeds the beat up a little, to a limit where it is still musical. */
const tempoFor = (streak: number, top: number) => 1 + Math.min(streak, top) * 0.06;

/** A riddle, a line from the book or a "what comes next", answered out loud. As in Antakshari, answers link by their letters when they can. */
export function Antakshari({ view, finished, play, gameId, sessionId }: GameProps<"antakshari">) {
  const [phase, setPhase] = useState<Phase>("ready");
  const [mode, setMode] = useState<"speak" | "type">("speak");
  const [language, setLanguage] = useState<"book" | "hinglish">("book");
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The round on stage stays put while its answer is shown, although the server is already on the next one.
  const [shown, setShown] = useState<Views["antakshari"] | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const [retry, setRetry] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [turn, setTurn] = useState(0);
  const band = useBand("antakshari", gameId, sessionId, useCallback(() => setPhase("ready"), []));
  const { ask, give } = useAnswer<Typed>();
  const mic = useMic();
  const settling = useRef(false);
  useEffect(() => {
    // Giving up stops the music at once. A last answer is shown first.
    if (finished && !settling.current) band.stop();
  }, [finished, band]);

  const begin = async () => {
    setProblem(null);
    let speak = mode === "speak";
    if (speak && !(await mic.allow())) {
      speak = false;
      setMode("type");
      setProblem("ReadQuest can't use the microphone, so type your answers instead. You can allow it in your phone's settings.");
    }
    const keyFor = (n: number) => `${n}${language === "hinglish" ? "h" : ""}`;
    let now = view;
    band.tempo(tempoFor(now.streak, now.topStreak));
    await band.start(async () => {
      while (now.round) {
        const n = now.number - 1;
        setShown(now);
        setLast(null);
        setRetry(null);
        setTyped("");
        setPhase("voice");
        settling.current = false;
        if (n + 1 < now.total) band.prepare(keyFor(n)).then(() => band.prepare(keyFor(n + 1)));
        await band.say(keyFor(n), (language === "hinglish" && now.round.hinglish) || now.round.clue, { every: 2 });
        for (;;) {
          setPhase("answer");
          settling.current = false;
          setTurn((t) => t + 1);
          let move: Typed | Recording | null;
          if (speak) {
            band.level(LEVEL.mic);
            setListening(true);
            let pressed = false;
            const stopped = band.stopper();
            const button = ask(SPEAK_MS).then((p) => ((pressed = !!p), p));
            const said = await band.until(mic.listen(SPEAK_MS, () => pressed || stopped()));
            setListening(false);
            move = pressed ? await band.until(button) : said;
            band.level(LEVEL.answer);
          } else move = await band.until(ask(TYPE_MS));
          setPhase("checking");
          settling.current = true;
          const res = await band.until(play({ ...(move ?? { type: "miss" }) }));
          if (!res) {
            if (!speak || move?.type !== "say") return setPhase("ready");
            speak = false;
            setMode("type");
            continue;
          }
          now = res.view;
          if (move?.type === "hint") {
            setShown(now);
            continue;
          }
          const f = res.feedback as unknown as Last & { retry?: boolean };
          if (f.retry) {
            setRetry(f.heard ?? "");
            setTyped("");
            continue;
          }
          setRetry(null);
          setLast(f);
          setPhase("shown");
          band.tempo(tempoFor(f.streak, now.topStreak));
          band.effect(f.correct ? "right" : "wrong");
          (f.correct ? good : bad)();
          break;
        }
        await band.wait(1700);
      }
    }, { recording: speak });
    settling.current = false;
    setPhase("ready");
  };

  if (finished && phase !== "checking" && phase !== "shown") {
    return (
      <View style={{ gap: 16 }}>
        <Stage>
          <T kind="title" style={{ color: "#FFFFFF" }}>{t("{n} of {of}", { n: view.results.filter(Boolean).length, of: view.total })}</T>
          <T style={{ color: "#FFFFFF", textAlign: "center" }}>{view.chancesLeft ? t("You kept the chain going to the end.") : t("The chain broke this time.")}</T>
        </Stage>
        <Chain words={view.chain} results={view.results} />
      </View>
    );
  }
  if (phase === "ready" || !shown?.round) {
    return (
      <Ready icon="account-voice" title="Antakshari" resume={view.number > 1} onStart={begin}
        steps={["Listen to the clue from your chapter.", view.hasHinglish ? "Say the answer out loud. English, Hindi or Hinglish all work." : "Say the answer out loud.", "Every right answer in a row speeds up the beat. Three misses end the game."]}>
        {problem ? <Notice>{problem}</Notice> : null}
        {view.hasHinglish ? <Choice label="Clues in" value={language} onChange={setLanguage} options={[{ value: "book", label: "Book's language", icon: "book-open-variant" }, { value: "hinglish", label: "Hinglish", icon: "translate" }]} /> : null}
        <Choice label="Answer by" value={mode} onChange={setMode} options={[{ value: "speak", label: "Speaking", icon: "microphone" }, { value: "type", label: "Typing", icon: "keyboard-outline" }]} />
      </Ready>
    );
  }
  const r = shown.round;
  const send = () => typed.trim() && give({ type: "say", heard: typed.trim() });
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <T kind="small">{t("Clue {n} of {of}", { n: shown.number, of: shown.total })}</T>
        <Streak count={view.streak} />
        <Chances left={view.chancesLeft} of={3} />
      </View>
      <Chain words={shown.chain} results={shown.results} />
      <Stage>
        {r.link ? <View style={st.link}><T kind="strong" style={{ color: color.onGold }}>{t("Chain link: starts with {letter}", { letter: r.link })}</T></View> : null}
        <Lyrics band={band} text={(language === "hinglish" && r.hinglish) || r.clue} live={phase === "voice"} size={22} />
      </Stage>
      <View style={{ minHeight: 8 }}>{phase === "answer" ? <Countdown key={turn} ms={mode === "speak" ? SPEAK_MS : TYPE_MS} /> : null}</View>
      {r.hint ? <T style={{ textAlign: "center" }}>{t("Hint")}: {r.hint}</T> : null}
      {last ? <Verdict tone={last.correct ? "good" : "bad"} title={last.correct ? `${last.answer}!` : t("It was: {word}", { word: last.answer })}>{last.heard && mode === "speak" ? t("I heard “{words}”.", { words: last.heard }) : null}</Verdict>
        : retry !== null ? <Verdict tone="wait" title="One more go">{mode === "type" ? t("That's not it yet.") : retry ? t("I heard “{words}”.", { words: retry }) : t("I didn't catch that.")}</Verdict>
        : phase === "checking" ? <Verdict tone="wait" title="Checking" /> : null}
      {listening ? <MicButton level={mic.level} onPress={mic.done} /> : null}
      {mode === "type" && !last ? (
        <View>
          <Field label="Your answer" value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} returnKeyType="send" onSubmitEditing={send} submitBehavior="submit" />
          <Button label="Answer" disabled={phase !== "answer" || !typed.trim()} onPress={send} />
        </View>
      ) : null}
      {!last ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button kind="plain" icon="lightbulb-on-outline" label="Hint" disabled={phase !== "answer" || !!r.hint} onPress={() => give({ type: "hint" })} style={{ flex: 1 }} />
          <Button kind="plain" icon="skip-next" label="Pass" disabled={phase !== "answer"} onPress={() => give({ type: "miss" })} style={{ flex: 1 }} />
        </View>
      ) : null}
    </View>
  );
}
/** The answers so far, joined like links. */
function Chain({ words, results }: { words: string[]; results: boolean[] }) {
  if (!words.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }} accessible accessibilityLabel={`${t("Chain so far")}: ${words.join(", ")}`}>
      {words.map((w, i) => <View key={i} style={[st.word, { backgroundColor: results[i] ? color.leafPale : color.ribbonPale }]}><T kind="strong" style={{ fontSize: 14, lineHeight: 20 }} numberOfLines={1}>{w}</T></View>)}
    </View>
  );
}
const st = themed(() => ({
  link: { backgroundColor: color.gold, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 2 },
  word: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3, maxWidth: "100%" },
}));
