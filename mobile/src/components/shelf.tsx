import { Pressable, StyleSheet, Text, View } from "react-native";
import { color, font, GAMES } from "@/lib/theme";
import type { ChapterDetail, GameType } from "@/lib/types";
import { Icon } from "./ui";

const TYPES = Object.keys(GAMES) as GameType[];
type Volume = ChapterDetail["games"][number];

const PER_SHELF = 4;
/** A chapter's games as books, four to a shelf. A finished game has a ribbon hanging from it. */
export function Shelf({ games, order, next, onOpen }: { games?: Volume[]; order?: GameType[]; next?: GameType | null; onOpen?: (g: Volume) => void }) {
  const types = order ?? TYPES;
  const rows = Array.from({ length: Math.ceil(types.length / PER_SHELF) }, (_, i) => types.slice(i * PER_SHELF, (i + 1) * PER_SHELF));
  return (
    <View style={{ gap: 18 }}>
      {rows.map((row, i) => (
        <View key={i}>
          <View style={st.row}>
            {row.map((type) => {
              const g = games?.find((x) => x.type === type);
              const look = GAMES[type];
              const off = !!g && g.status !== "ready";
              const state = off ? "not available yet" : g?.completed ? "completed" : type === next ? "up next" : "not played";
              return (
                <Pressable key={type} disabled={!onOpen || !g} onPress={() => g && onOpen?.(g)} accessibilityRole="button" accessibilityLabel={`${look.name}, ${state}`}
                  style={({ pressed }) => [st.volume, { height: look.height, backgroundColor: off ? color.line : look.cloth }, pressed && { transform: [{ translateY: -8 }] }]}>
                  <View style={[st.band, { backgroundColor: off ? color.soft : look.text }]} />
                  <Icon name={look.icon} size={30} tint={off ? color.soft : look.text} />
                  <Text numberOfLines={2} maxFontSizeMultiplier={1.15} style={[st.name, { color: off ? color.soft : look.text }]}>{look.name}</Text>
                  {g?.completed ? <View style={st.ribbon}><Icon name={g.perfect ? "star" : "check-bold"} size={14} tint="#FFFFFF" /></View> : null}
                  {type === next && !g?.completed ? <View style={st.next} /> : null}
                </Pressable>
              );
            })}
            {Array.from({ length: PER_SHELF - row.length }, (_, n) => <View key={n} style={{ flex: 1 }} />)}
          </View>
          <View style={st.board} />
        </View>
      ))}
    </View>
  );
}
const st = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 5, paddingHorizontal: 10 },
  volume: { flex: 1, borderTopLeftRadius: 3, borderTopRightRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 2, gap: 6 },
  band: { position: "absolute", top: 10, left: 0, right: 0, height: 2, opacity: 0.45 },
  name: { fontFamily: font.display, fontSize: 14, lineHeight: 18, textAlign: "center" },
  board: { height: 10, backgroundColor: color.ink, borderRadius: 3 },
  ribbon: { position: "absolute", top: 0, right: 8, width: 22, height: 34, backgroundColor: color.ribbon, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, alignItems: "center", justifyContent: "center", borderWidth: 1, borderTopWidth: 0, borderColor: "#FFFFFF" },
  next: { position: "absolute", bottom: 8, width: 26, height: 5, borderRadius: 3, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: color.ink },
});
