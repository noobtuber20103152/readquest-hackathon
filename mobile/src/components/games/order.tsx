import { useState } from "react";
import { Animated, View } from "react-native";
import { bad, good, tap } from "@/lib/haptics";
import { t } from "@/lib/i18n";
import { color, themed } from "@/lib/theme";
import type { GameProps } from "@/lib/types";
import { usePan } from "@/lib/use-pan";
import { Button, Icon, IconButton, T } from "../ui";

const ROW = 84;

export function OrderIt({ view, busy, finished, play }: GameProps<"order">) {
  const [order, setOrder] = useState(view.order);
  const [dirty, setDirty] = useState(false);
  const text = new Map(view.cards.map((c) => [c.id, c.text]));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    tap();
    setDirty(true);
    setOrder((o) => {
      const next = [...o];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  };
  const submit = async () => {
    const res = await play({ type: "submit", order });
    if (!res) return;
    setDirty(false);
    (res.feedback.correct ? good : bad)();
  };
  const right = dirty ? null : view.right;
  if (view.solution) {
    return (
      <View style={{ gap: 10 }}>
        <T kind="heading">{view.title}</T>
        {view.solution.map((s, i) => <View key={i} style={[st.card, { borderColor: right?.[i] ? color.leaf : color.line }]}><T kind="heading" style={{ width: 28 }}>{i + 1}</T><T style={{ flex: 1 }}>{s}</T>{right?.[i] ? <Icon name="check-circle" tint={color.leaf} /> : null}</View>)}
        <T style={{ marginTop: 6 }}>{view.explanation}</T>
      </View>
    );
  }
  return (
    <View>
      <T kind="heading">{view.title}</T>
      <T style={{ color: color.soft, marginBottom: 14 }}>{t("Drag the cards by their handles, or use the arrows. The first one goes on top.")}</T>
      <View style={{ height: order.length * ROW }}>
        {order.map((id, i) => <Row key={id} index={i} count={order.length} text={text.get(id)!} right={right?.[i]} disabled={busy || finished} onMove={move} />)}
      </View>
      {right ? <T kind="strong" accessibilityLiveRegion="polite" style={{ textAlign: "center", marginVertical: 8 }}>{t("{n} of {of} in the right place", { n: right.filter(Boolean).length, of: right.length })}</T> : null}
      <Button label="Check order" busy={busy} disabled={!!right} onPress={submit} style={{ marginTop: 10 }} />
      <T kind="small" style={{ textAlign: "center", marginTop: 8 }}>{t("{n} of {of} tries left", { n: view.maxTries - view.tries, of: view.maxTries })}</T>
    </View>
  );
}
function Row({ index, count, text, right, disabled, onMove }: { index: number; count: number; text: string; right?: boolean; disabled: boolean; onMove: (from: number, to: number) => void }) {
  const [offset] = useState(() => new Animated.Value(0));
  const [held, setHeld] = useState(false);
  const release = (dy: number) => {
    offset.setValue(0);
    setHeld(false);
    onMove(index, Math.max(0, Math.min(count - 1, index + Math.round(dy / ROW))));
  };
  const pan = usePan({
    enabled: !disabled,
    onStart: () => { tap(); setHeld(true); },
    onMove: (_, dy) => offset.setValue(dy),
    onEnd: (_, dy) => release(dy),
    onCancel: () => release(0),
  });
  return (
    <Animated.View style={{ position: "absolute", left: 0, right: 0, top: index * ROW, height: ROW - 8, zIndex: held ? 2 : 1, transform: [{ translateY: offset }, { scale: held ? 1.03 : 1 }] }}>
      <View style={[st.card, { flex: 1 }, held && { borderColor: color.ink }, right === true && { borderColor: color.leaf, backgroundColor: color.leafPale }, right === false && { borderColor: color.ribbon }]}>
        <View {...pan} style={st.handle} accessible={false}><Icon name="drag" size={28} tint={color.soft} /></View>
        <T maxFontSizeMultiplier={1.15} numberOfLines={3} style={{ flex: 1, fontSize: text.length > 70 ? 14 : 16, lineHeight: text.length > 70 ? 19 : 21 }}>{text}</T>
        <View style={{ marginRight: -8 }}>
          <View style={{ height: 36, justifyContent: "center" }}><IconButton name="chevron-up" label={`${t("Move up")}: ${text}`} disabled={disabled || index === 0} onPress={() => onMove(index, index - 1)} /></View>
          <View style={{ height: 36, justifyContent: "center" }}><IconButton name="chevron-down" label={`${t("Move down")}: ${text}`} disabled={disabled || index === count - 1} onPress={() => onMove(index, index + 1)} /></View>
        </View>
      </View>
    </Animated.View>
  );
}
const st = themed(() => ({
  card: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 60, borderWidth: 2, borderColor: color.line, borderRadius: 12, backgroundColor: color.card, paddingHorizontal: 12 },
  handle: { width: 48, alignSelf: "stretch", marginLeft: -12, alignItems: "center", justifyContent: "center" },
}));
