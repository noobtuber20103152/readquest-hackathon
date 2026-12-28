import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Modal, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { celebrate } from "@/lib/sound";
import { color, font, GAMES, themed, type IconName } from "@/lib/theme";
import { Button, Icon, T } from "./ui";

export interface Moment {
  sound: "perfect" | "open" | "level";
  icon: IconName;
  title: string;
  body: string;
  /** Shown large in place of the icon, such as the new level. */
  number?: number;
}
const PIECES = 34;
const CLOTHS = Object.values(GAMES).map((g) => g.cloth).filter((c) => c !== "#1B2A4A");

/** Shows each big moment in turn, over the whole screen, with bookmarks raining down. */
export function Celebration({ moments, onDone }: { moments: Moment[]; onDone: () => void }) {
  const [at, setAt] = useState(0);
  const [still, setStill] = useState<boolean>();
  const m = moments[at];
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill, () => setStill(false));
  }, []);
  const sound = m?.sound;
  useEffect(() => {
    if (sound) celebrate(sound);
  }, [sound, at]);
  if (!m) return null;
  const next = () => (at + 1 < moments.length ? setAt(at + 1) : onDone());
  return (
    <Modal visible animationType="fade" transparent statusBarTranslucent onRequestClose={next}>
      <View style={{ flex: 1, backgroundColor: color.stage }}>
        {still === false ? <Rain key={at} /> : null}
        <SafeAreaView style={st.middle} accessibilityViewIsModal>
          <Medal key={at} moment={m} still={still !== false} />
          <T kind="title" style={{ color: "#FFFFFF", textAlign: "center", fontSize: 34, lineHeight: 44 }}>{m.title}</T>
          <T style={{ color: "#FFFFFF", textAlign: "center", fontSize: 18, lineHeight: 27, maxWidth: 320 }}>{m.body}</T>
          <Button label="Continue" onPress={next} style={{ marginTop: 28, minWidth: 220 }} />
        </SafeAreaView>
      </View>
    </Modal>
  );
}
function Medal({ moment: m, still }: { moment: Moment; still: boolean }) {
  const [pop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) pop.setValue(1);
    else Animated.spring(pop, { toValue: 1, friction: 4, tension: 70, useNativeDriver: true }).start();
  }, [pop, still]);
  return (
    <Animated.View style={[st.medal, { transform: [{ scale: pop }] }]} accessible={false}>
      {m.number ? <T style={{ fontFamily: font.heavy, fontSize: 76, lineHeight: 100, color: color.onGold }}>{m.number}</T> : <Icon name={m.icon} size={84} tint={color.onGold} />}
    </Animated.View>
  );
}
function Rain() {
  const { width, height } = useWindowDimensions();
  const [fall] = useState(() => new Animated.Value(0));
  const [pieces] = useState(() => Array.from({ length: PIECES }, (_, i) => ({
    x: Math.random(), delay: Math.random() * 0.35, drift: (Math.random() - 0.5) * 120, turn: 180 + Math.random() * 540, cloth: CLOTHS[i % CLOTHS.length], size: 9 + Math.random() * 9,
  })));
  useEffect(() => {
    const run = Animated.timing(fall, { toValue: 1, duration: 3600, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [fall]);
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
      {pieces.map((p, i) => {
        const range = { inputRange: [p.delay, Math.min(1, p.delay + 0.65)], extrapolate: "clamp" as const };
        return (
          <Animated.View key={i} style={{
            position: "absolute", left: p.x * width, top: -60, width: p.size, height: p.size * 2.6, borderRadius: 2, backgroundColor: p.cloth,
            transform: [{ translateY: fall.interpolate({ ...range, outputRange: [0, height + 120] }) }, { translateX: fall.interpolate({ ...range, outputRange: [0, p.drift] }) }, { rotate: fall.interpolate({ ...range, outputRange: ["0deg", `${p.turn}deg`] }) }],
          }} />
        );
      })}
    </View>
  );
}
const st = themed(() => ({
  middle: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 10 },
  medal: { width: 168, height: 190, borderRadius: 28, borderBottomLeftRadius: 84, borderBottomRightRadius: 84, backgroundColor: color.gold, alignItems: "center", justifyContent: "center", marginBottom: 18 },
}));
