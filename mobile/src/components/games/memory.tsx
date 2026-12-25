import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { good, tap } from "@/lib/haptics";
import { color, GAMES } from "@/lib/theme";
import type { GameProps, Views } from "@/lib/types";
import { Icon, T } from "../ui";

export function Memory({ view, finished, play }: GameProps<"memory">) {
  const [open, setOpen] = useState<number[]>([]);
  const checking = useRef(false);
  const flip = async (id: number) => {
    if (checking.current || open.includes(id)) return;
    tap();
    const now = [...open, id];
    setOpen(now);
    if (now.length < 2) return;
    checking.current = true;
    const res = await play({ type: "flip", a: now[0], b: now[1] });
    if (res?.feedback.match) good();
    // Leave a miss on screen long enough to read both cards.
    else if (res) await new Promise((r) => setTimeout(r, 1300));
    setOpen([]);
    checking.current = false;
  };
  const matched = view.cards.filter((c) => c.matched).length / 2;
  return (
    <View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}><T kind="strong">{matched} of {view.pairs} pairs</T><T>{view.moves} {view.moves === 1 ? "move" : "moves"}</T></View>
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
    <Pressable style={st.card} disabled={up} onPress={onPress} accessibilityRole="button" accessibilityLabel={up ? `${card.text}${card.matched ? ", matched" : ""}` : `Card ${card.id + 1}, face down`}>
      <Animated.View style={[st.face, { backgroundColor: GAMES.memory.cloth }, face("0deg", "180deg")]}><Icon name="bookmark" tint="rgba(255,255,255,0.55)" size={30} /></Animated.View>
      <Animated.View style={[st.face, { backgroundColor: card.matched ? color.leafPale : color.card, borderWidth: 2, borderColor: card.matched ? color.leaf : card.side === "left" ? GAMES.memory.cloth : color.line }, face("180deg", "360deg")]}>
        <T kind={card.side === "left" ? "strong" : "body"} maxFontSizeMultiplier={1.15} style={{ textAlign: "center", fontSize: long ? 12.5 : 15, lineHeight: long ? 16 : 19 }}>{card.text}</T>
      </Animated.View>
    </Pressable>
  );
}
const st = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 },
  card: { width: "33.333%", height: 112, padding: 4 },
  face: { position: "absolute", top: 4, left: 4, right: 4, bottom: 4, borderRadius: 10, alignItems: "center", justifyContent: "center", padding: 5, backfaceVisibility: "hidden" },
});
