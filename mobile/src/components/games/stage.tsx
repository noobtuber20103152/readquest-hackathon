import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Animated, Easing, Pressable, Text, View } from "react-native";
import type { Band } from "@/lib/band";
import { t } from "@/lib/i18n";
import { color, font, type IconName, themed } from "@/lib/theme";
import { Button, Icon, T } from "../ui";

/** The dark panel the words are performed on. */
export const Stage = ({ children }: { children: ReactNode }) => <View style={st.stage}>{children}</View>;

/** Words light up as they are spoken, each for a share of the line that matches its length. */
export function Lyrics({ band, text, live, size = 25, children }: { band: Band; text: string; live: boolean; size?: number; children?: ReactNode }) {
  const progress = useSyncExternalStore(band.subscribe, band.getProgress, band.getProgress);
  // A line break in the text stays with the word before it.
  const words = text.match(/\S+\n?/g) ?? [];
  const length = words.join("").length;
  const starts = words.map((_, i) => words.slice(0, i).join("").length / length);
  return (
    <Text accessibilityLabel={text} style={[st.lyric, { fontSize: size, lineHeight: size * 1.4 }]}>
      {words.map((w, i) => <Text key={i} style={{ color: !live || progress > starts[i] ? color.gold : "#8EA0C4" }}>{w.endsWith("\n") ? w : `${w} `}</Text>)}
      {children}
    </Text>
  );
}

/** Runs down while the player has time to answer. */
export function Countdown({ ms }: { ms: number }) {
  const [left] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const run = Animated.timing(left, { toValue: 0, duration: ms, easing: Easing.linear, useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [left, ms]);
  return <View accessible accessibilityLabel={t("Time to answer")} style={st.track}><Animated.View style={[st.fill, { width: left.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]} /></View>;
}

export function Choice<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: { value: V; label: string; icon: IconName }[]; onChange: (v: V) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t(label)} style={{ gap: 6 }}>
      <T kind="strong">{t(label)}</T>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t(o.label)} onPress={() => onChange(o.value)} style={[st.choice, options.length > 2 && st.stacked, on && { borderColor: color.ink, backgroundColor: color.goldPale }]}>
              <Icon name={o.icon} /><T kind="strong" style={[{ textAlign: "center" }, options.length < 3 && { flexShrink: 1 }]}>{t(o.label)}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Shown before the music starts, and again if the player leaves partway. */
export function Ready({ icon, title, steps, resume, busy, onStart, children }: {
  icon: IconName; title: string; steps: string[]; resume: boolean; busy?: boolean; onStart: () => void; children?: ReactNode;
}) {
  return (
    <View style={{ gap: 18 }}>
      <Stage>
        <Icon name={icon} size={54} tint={color.gold} />
        <T kind="title" style={{ color: "#FFFFFF", textAlign: "center" }}>{title}</T>
      </Stage>
      {resume ? <T style={{ textAlign: "center" }}>{t("Paused. Pick up where you left off.")}</T> : (
        <View style={{ gap: 8 }}>
          {steps.map((s, i) => <View key={s} style={{ flexDirection: "row", gap: 10 }}><T kind="strong" style={{ width: 18 }}>{i + 1}.</T><T style={{ flex: 1 }}>{t(s)}</T></View>)}
        </View>
      )}
      {children}
      <Button icon="play" label={resume ? "Continue" : "Start the music"} busy={busy} onPress={onStart} />
    </View>
  );
}

/** Tap when finished speaking. It also stops by itself after a pause. */
export function MicButton({ level, onPress }: { level: number; onPress: () => void }) {
  return (
    <View style={{ alignItems: "center", gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t("Listening. Tap when you've answered")} onPress={onPress} style={st.micWrap}>
        <View style={[st.halo, { transform: [{ scale: 1 + level * 0.45 }] }]} />
        <View style={st.mic}><Icon name="microphone" size={38} tint="#FFFFFF" /></View>
      </Pressable>
      <T kind="small">{t("Listening. Say it now")}</T>
    </View>
  );
}
/** What just happened, in the same place and shape in every audio game. */
export function Verdict({ tone, title, children }: { tone: "good" | "bad" | "wait"; title: string; children?: string | null }) {
  const [bg, tint, icon]: [string, string, IconName] = tone === "good" ? [color.leafPale, color.leaf, "check-circle"] : tone === "bad" ? [color.ribbonPale, color.ribbon, "close-circle"] : [color.goldPale, color.ink, "ear-hearing"];
  return (
    <View accessibilityLiveRegion="polite" style={[st.verdict, { backgroundColor: bg }]}>
      <Icon name={icon} tint={tint} />
      <View style={{ flex: 1 }}><T kind="strong">{t(title)}</T>{children ? <T>{children}</T> : null}</View>
    </View>
  );
}
export function Chances({ left, of }: { left: number; of: number }) {
  return (
    <View style={{ flexDirection: "row" }} accessible accessibilityLabel={t("{n} chances left", { n: left })}>
      {Array.from({ length: of }, (_, i) => <Icon key={i} name={i < left ? "heart" : "heart-outline"} size={19} tint={color.ribbon} />)}
    </View>
  );
}
export function Streak({ count }: { count: number }) {
  return (
    <View accessible accessibilityLabel={`${t("Streak")} ${count}`} style={[st.streak, count > 1 && { backgroundColor: color.gold }]}>
      <Icon name="fire" size={18} tint={count > 1 ? color.onGold : color.soft} /><T kind="strong" style={{ color: count > 1 ? color.onGold : color.soft }}>{count > 1 ? t("{n} in a row", { n: count }) : t("Streak")}</T>
    </View>
  );
}
const st = themed(() => ({
  stage: { backgroundColor: color.stage, borderRadius: 16, padding: 20, minHeight: 190, alignItems: "center", justifyContent: "center", gap: 12 },
  lyric: { fontFamily: font.display, textAlign: "center" },
  track: { height: 8, borderRadius: 4, backgroundColor: color.line, overflow: "hidden" },
  fill: { height: 8, backgroundColor: color.ribbon },
  choice: { flex: 1, minHeight: 50, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 2, borderColor: color.line, backgroundColor: color.card, paddingHorizontal: 8 },
  /** Three or more side by side are too narrow for a label beside its icon. */
  stacked: { flexDirection: "column", justifyContent: "flex-start", gap: 4, paddingVertical: 10, paddingHorizontal: 6 },
  micWrap: { width: 116, height: 116, alignItems: "center", justifyContent: "center" },
  halo: { position: "absolute", width: 80, height: 80, borderRadius: 40, backgroundColor: color.ribbon, opacity: 0.22 },
  mic: { width: 80, height: 80, borderRadius: 40, backgroundColor: color.ribbon, alignItems: "center", justifyContent: "center" },
  verdict: { flexDirection: "row", gap: 10, padding: 12, borderRadius: 12, alignItems: "center", minHeight: 56 },
  streak: { flexDirection: "row", gap: 4, alignItems: "center", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 14, backgroundColor: color.card },
}));
