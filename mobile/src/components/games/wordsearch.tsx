import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Line } from "react-native-svg";
import { bad, good } from "@/lib/haptics";
import { fit, showWord } from "@/lib/letters";
import { color, font } from "@/lib/theme";
import type { Cell, GameProps } from "@/lib/types";
import { usePan } from "@/lib/use-pan";
import { Bar, Button, T } from "../ui";

/** Snaps a drag to the nearest of the eight directions, so diagonals are easy to hit. */
function snap(from: Cell, to: Cell, n: number): Cell {
  const dr = to[0] - from[0];
  const dc = to[1] - from[1];
  if (!dr && !dc) return from;
  const angle = Math.round(Math.atan2(dr, dc) / (Math.PI / 4)) * (Math.PI / 4);
  const [sr, sc] = [Math.round(Math.sin(angle)), Math.round(Math.cos(angle))];
  const steps = Math.max(Math.abs(dr), Math.abs(dc));
  for (let k = steps; k >= 0; k--) {
    const [r, c] = [from[0] + sr * k, from[1] + sc * k];
    if (r >= 0 && c >= 0 && r < n && c < n) return [r, c];
  }
  return from;
}

export function WordSearch({ view, busy, finished, play }: GameProps<"wordsearch">) {
  const n = view.grid.length;
  const show = (word: string) => showWord(word, view.alphabet);
  const [width, setWidth] = useState(0);
  const [line, setLine] = useState<{ from: Cell; to: Cell } | null>(null);
  const size = width / n;
  const drag = useRef<{ from: Cell; to: Cell; x: number; y: number } | null>(null);
  const cellAt = (x: number, y: number): Cell => {
    const clamp = (v: number) => Math.max(0, Math.min(n - 1, Math.floor(v / size)));
    return [clamp(y), clamp(x)];
  };
  const stop = () => {
    drag.current = null;
    setLine(null);
  };
  const pan = usePan({
    enabled: !finished && !busy,
    onStart(x, y) {
      const from = cellAt(x, y);
      drag.current = { from, to: from, x, y };
      setLine({ from, to: from });
    },
    onMove(dx, dy) {
      const d = drag.current;
      if (!d) return;
      const to = snap(d.from, cellAt(d.x + dx, d.y + dy), n);
      if (to[0] === d.to[0] && to[1] === d.to[1]) return;
      d.to = to;
      setLine({ from: d.from, to });
    },
    async onEnd() {
      const d = drag.current;
      if (d && (d.from[0] !== d.to[0] || d.from[1] !== d.to[1])) {
        const res = await play({ type: "select", from: d.from, to: d.to });
        if (res) (res.feedback.found ? good : bad)();
      }
      stop();
    },
    onCancel: stop,
  });
  const mid = (c: Cell) => ({ x: (c[1] + 0.5) * size, y: (c[0] + 0.5) * size });
  const stroke = (from: Cell, to: Cell, tint: string, key: string, opacity = 1) => {
    const [a, b] = [mid(from), mid(to)];
    return <Line key={key} x1={a.x} y1={a.y} x2={b.x + 0.01} y2={b.y} stroke={tint} strokeOpacity={opacity} strokeWidth={size * 0.78} strokeLinecap="round" />;
  };
  const found = view.words.filter((w) => w.found).length;
  return (
    <View style={{ gap: 14 }}>
      <View {...pan} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessible accessibilityLabel={`Letter grid, ${n} by ${n}. Rows: ${view.grid.map(show).join("; ")}`} style={{ aspectRatio: 1, backgroundColor: color.card, borderRadius: 12, overflow: "hidden" }}>
        {width ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={width} height={width} style={StyleSheet.absoluteFill}>
              {view.found.map((f) => stroke(f.from, f.to, "#A9DDBE", f.word))}
              {view.missed.map((f) => stroke(f.from, f.to, color.ribbonPale, f.word))}
              {view.hints.filter((h) => !view.words.find((w) => w.word === h.word)?.found).map((h) => stroke(h.cell, h.cell, color.gold, `h${h.word}`))}
              {line ? stroke(line.from, line.to, "#7CC6E8", "now", 0.75) : null}
            </Svg>
            {view.grid.map((row, r) => <View key={r} style={{ flexDirection: "row" }}>{[...row].map((l, c) => <View key={c} style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}><Text allowFontScaling={false} style={{ fontFamily: font.display, fontSize: size * 0.56 * fit(show(l)), lineHeight: size * 0.8, color: color.ink }}>{show(l)}</Text></View>)}</View>)}
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><View style={{ flex: 1 }}><Bar label="Words found" value={(found / view.words.length) * 100} tint={color.leaf} /></View><T kind="strong">{found} of {view.words.length}</T></View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {view.words.map((w) => (
          <View key={w.word} accessible accessibilityLabel={`${show(w.word)}${w.found ? ", found" : ""}`} style={[st.word, w.found && { backgroundColor: color.leafPale }]}>
            <T kind="strong" style={[{ fontSize: 15 }, w.found && { textDecorationLine: "line-through", color: color.leaf }]}>{show(w.word)}</T>
          </View>
        ))}
      </View>
      {!finished ? <Button kind="quiet" icon="lightbulb-on-outline" label="Show where a word starts" disabled={busy} onPress={() => play({ type: "hint" })} /> : null}
    </View>
  );
}
const st = StyleSheet.create({ word: { backgroundColor: color.card, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 5 } });
