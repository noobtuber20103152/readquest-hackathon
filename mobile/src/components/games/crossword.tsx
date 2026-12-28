import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { bad, good, tap } from "@/lib/haptics";
import { t } from "@/lib/i18n";
import { fit, showWord } from "@/lib/letters";
import { color, font, themed } from "@/lib/theme";
import type { GameProps, Views } from "@/lib/types";
import { Button, IconButton, T } from "../ui";
import { Keyboard } from "./keyboard";

type Entry = Views["crossword"]["entries"][number];
const cellsOf = (e: Entry) => Array.from({ length: e.length }, (_, i) => `${e.row + (e.dir === "down" ? i : 0)},${e.col + (e.dir === "across" ? i : 0)}`);

export function Crossword({ view, busy, finished, play }: GameProps<"crossword">) {
  const [cells, setCells] = useState(view.cells);
  const [wrong, setWrong] = useState<string[]>([]);
  const [entryId, setEntryId] = useState(view.entries[0].id);
  const [cell, setCell] = useState(cellsOf(view.entries[0])[0]);
  const [width, setWidth] = useState(0);
  const entry = view.entries.find((e) => e.id === entryId)!;
  const path = cellsOf(entry);
  const size = Math.min(width / view.cols, 46);
  const active = new Set(view.active);
  const numbers = new Map(view.entries.map((e) => [`${e.row},${e.col}`, e.number]));
  const shown = finished ? view.cells : cells;

  // Save letters after a pause in typing, so leaving mid-puzzle keeps them.
  const saved = useRef(JSON.stringify(view.cells));
  useEffect(() => {
    const key = JSON.stringify(cells);
    if (finished || key === saved.current) return;
    const t = setTimeout(async () => {
      const res = await play({ type: "fill", cells });
      if (res) saved.current = key;
      if (res?.finished) good();
    }, view.active.every((k) => cells[k]) ? 0 : 900);
    return () => clearTimeout(t);
  }, [cells, finished, play, view.active]);

  const choose = (e: Entry, at?: string) => {
    setEntryId(e.id);
    setCell(at ?? cellsOf(e).find((k) => !cells[k]) ?? cellsOf(e)[0]);
  };
  const press = (k: string) => {
    tap();
    const here = view.entries.filter((e) => cellsOf(e).includes(k));
    // Tapping the same square again switches between across and down.
    choose(k === cell ? (here.find((e) => e.id !== entryId) ?? entry) : (here.find((e) => e.id === entryId) ?? here[0]), k);
  };
  const type = (letter: string) => {
    if (!view.revealed.includes(cell)) setCells((c) => ({ ...c, [cell]: letter }));
    setWrong((w) => w.filter((k) => k !== cell));
    const i = path.indexOf(cell);
    if (i < path.length - 1) setCell(path[i + 1]);
  };
  const erase = () => {
    const i = path.indexOf(cell);
    const at = cells[cell] && !view.revealed.includes(cell) ? cell : path[Math.max(0, i - 1)];
    if (!view.revealed.includes(at)) setCells((c) => ({ ...c, [at]: "" }));
    setCell(at);
  };
  const act = async (move: Record<string, unknown>) => {
    const res = await play({ ...move, cells });
    if (!res) return;
    saved.current = JSON.stringify(res.view.cells);
    setCells(res.view.cells);
    const list = (res.feedback.wrong as string[] | undefined) ?? [];
    setWrong(list);
    if (move.type === "check") (list.length ? bad : good)();
  };
  const step = (by: number) => choose(view.entries[(view.entries.indexOf(entry) + by + view.entries.length) % view.entries.length]);
  return (
    <View style={{ flex: 1 }}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ alignItems: "center" }}>
        {width ? Array.from({ length: view.rows }, (_, r) => (
          <View key={r} style={{ flexDirection: "row" }}>
            {Array.from({ length: view.cols }, (_, c) => {
              const k = `${r},${c}`;
              const letter = showWord(shown[k] ?? "", view.alphabet);
              if (!active.has(k)) return <View key={k} style={{ width: size, height: size }} />;
              const bg = finished ? color.leafPale : k === cell ? color.gold : wrong.includes(k) ? color.ribbonPale : path.includes(k) ? color.goldPale : color.card;
              return (
                <Pressable key={k} disabled={finished} onPress={() => press(k)} accessibilityRole="button" accessibilityState={{ selected: k === cell }} accessibilityLabel={`${t("Row {r}, column {c}", { r: r + 1, c: c + 1 })}, ${letter || t("empty")}${wrong.includes(k) ? `, ${t("wrong")}` : ""}`}
                  style={[st.cell, { width: size - 2, height: size - 2, backgroundColor: bg }, wrong.includes(k) && { borderColor: color.ribbon, borderWidth: 2 }]}>
                  {numbers.has(k) ? <Text allowFontScaling={false} style={[st.number, { fontSize: size * 0.26 }]}>{numbers.get(k)}</Text> : null}
                  <Text allowFontScaling={false} style={{ fontFamily: font.display, fontSize: size * 0.54 * fit(letter), lineHeight: size * 0.74, marginTop: size * 0.1, color: view.revealed.includes(k) ? color.plum : k === cell && !finished ? color.onGold : color.ink }}>{letter}</Text>
                </Pressable>
              );
            })}
          </View>
        )) : null}
      </View>
      {finished ? null : (
        <>
          <View style={st.clue}>
            <IconButton name="chevron-left" label="Previous clue" onPress={() => step(-1)} />
            <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
              <T kind="strong">{entry.number} {entry.dir === "across" ? t("Across") : t("Down")}, {t("{n} letters", { n: entry.length })}{entry.solved ? `, ${t("solved")}` : ""}</T>
              <T style={{ lineHeight: 21 }}>{entry.clue}</T>
            </View>
            <IconButton name="chevron-right" label="Next clue" onPress={() => step(1)} />
          </View>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {([["Check", { type: "check" }], ["Show letter", { type: "revealLetter", cell }], ["Show word", { type: "revealWord", entry: entryId }]] as const).map(([label, move]) => (
              <Button key={label} kind="plain" label={label} disabled={busy} onPress={() => act(move)} style={{ flex: 1, paddingHorizontal: 4, minHeight: 46 }} />
            ))}
          </View>
          <Keyboard alphabet={view.alphabet} onLetter={type} onDelete={erase} />
        </>
      )}
      <View style={{ marginTop: 20, gap: 4 }}>
        {(["across", "down"] as const).map((dir) => (
          <View key={dir}>
            <T kind="heading">{dir === "across" ? t("Across") : t("Down")}</T>
            {view.entries.filter((e) => e.dir === dir).map((e) => (
              <Pressable key={e.id} accessibilityRole="button" disabled={finished} onPress={() => choose(e)} style={{ paddingVertical: 8 }}>
                <T style={[e.id === entryId && !finished && { fontFamily: font.strong }, e.solved && { color: color.leaf }]}>{e.number}. {e.clue} ({e.length})</T>
              </Pressable>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}
const st = themed(() => ({
  cell: { margin: 1, borderRadius: 4, borderWidth: 1, borderColor: color.edge, alignItems: "center", justifyContent: "center" },
  number: { position: "absolute", top: 0, left: 3, fontFamily: font.strong, color: color.ink },
  clue: { flexDirection: "row", alignItems: "center", minHeight: 76, marginVertical: 10, backgroundColor: color.goldPale, borderRadius: 12 },
}));
