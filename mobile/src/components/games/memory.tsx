import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, View } from "react-native";
import { good, tap } from "@/lib/haptics";
import { t, tn } from "@/lib/i18n";
import { color, GAMES, themed } from "@/lib/theme";
import type { GameProps, Views } from "@/lib/types";
import { Icon, T } from "../ui";

/** How long a miss stays up, so both cards can be read. */
const LOOK_MS = 1300;

export function Memory({ view, finished, play }: GameProps<"memory">) {
  // Every card face up that isn't matched yet: the one waiting for its partner, and pairs being checked or looked at.
  const [open, setOpen] = useState<number[]>([]);
  const first = useRef<number | null>(null);
  const flip = async (id: number) => {
    if (open.includes(id)) return;
    tap();
    setOpen((o) => [...o, id]);
    const a = first.current;
    if (a === null) {
      first.current = id;
      return;
    }
    // The next pair can start straight away, while this one is checked.
    first.current = null;
    const res = await play({ type: "flip", a, b: id });
    if (res?.feedback.match) good();
    else if (res) await new Promise((r) => setTimeout(r, LOOK_MS));
    setOpen((o) => o.filter((x) => x !== a && x !== id));
  };
  const matched = view.cards.filter((c) => c.matched).length / 2;
  return (
    <View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}><T kind="strong">{t("{n} of {of} pairs", { n: matched, of: view.pairs })}</T><T>{tn(view.moves, "1 move", "{n} moves")}</T></View>
      <View style={st.grid}>{view.cards.map((c) => <Card key={c.id} card={c} up={c.matched || finished || open.includes(c.id)} onPress={() => flip(c.id)} />)}</View>
    </View>
  );
}
function Card({ card, up, onPress }: { card: Views["memory"]["cards"][number]; up: boolean; onPress: () => void }) {
  const [turn] = useState(() => new Animated.Value(up ? 1 : 0));
  useEffect(() => {
    Animated.timing(turn, { toValue: up ? 1 : 0, duration: 260, useNativeDriver: true }).start();
  }, [up, turn]);
  const face = (from: string, to: string) => ({ transform: [{ perspective: 800 }, { rotateY: turn.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) }] });
  const long = card.text.length > 40;
  return (
    <Pressable style={st.card} disabled={up} onPress={onPress} accessibilityRole="button" accessibilityLabel={up ? `${card.text}${card.matched ? `, ${t("matched")}` : ""}` : t("Card {n}, face down", { n: card.id + 1 })}>
      <Animated.View style={[st.face, { backgroundColor: GAMES.memory.cloth }, face("0deg", "180deg")]}><Icon name="bookmark" tint="rgba(255,255,255,0.55)" size={30} /></Animated.View>
      <Animated.View style={[st.face, { backgroundColor: card.matched ? color.leafPale : color.card, borderWidth: 2, borderColor: card.matched ? color.leaf : card.side === "left" ? GAMES.memory.cloth : color.line }, face("180deg", "360deg")]}>
        <T kind={card.side === "left" ? "strong" : "body"} maxFontSizeMultiplier={1.15} style={{ textAlign: "center", fontSize: long ? 12.5 : 15, lineHeight: long ? 16 : 19 }}>{card.text}</T>
      </Animated.View>
    </Pressable>
  );
}
const st = themed(() => ({
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 },
  card: { width: "33.333%", height: 112, padding: 4 },
  face: { position: "absolute", top: 4, left: 4, right: 4, bottom: 4, borderRadius: 10, alignItems: "center", justifyContent: "center", padding: 5, backfaceVisibility: "hidden" },
}));
