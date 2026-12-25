import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { color, GAMES } from "@/lib/theme";
import type { QuestTask } from "@/lib/types";
import { Icon, T } from "./ui";

export const QuestList = ({ tasks }: { tasks: QuestTask[] }) => (
  <View style={{ gap: 10 }}>
    {tasks.map((t) => {
      const g = GAMES[t.gameType];
      return (
        <Pressable key={t.gameId} accessibilityRole="button" accessibilityLabel={`${g.name}, ${t.chapterTitle}${t.done ? ", done" : ""}`} onPress={() => router.push({ pathname: "/play/[id]", params: { id: t.gameId } })}
          style={({ pressed }) => [st.task, pressed && { opacity: 0.7 }]}>
          <View style={[st.icon, { backgroundColor: g.cloth }]}><Icon name={g.icon} tint={g.text} size={26} /></View>
          <View style={{ flex: 1 }}>
            <T kind="strong">{g.name}</T>
            <T kind="small" numberOfLines={1}>{t.reason === "revision" ? `Revise ${t.chapterTitle}` : t.chapterTitle}</T>
          </View>
          <Icon name={t.done ? "check-circle" : "chevron-right"} tint={t.done ? color.leaf : color.soft} size={26} />
        </Pressable>
      );
    })}
  </View>
);
const st = StyleSheet.create({
  task: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: color.card, borderRadius: 12, paddingRight: 12, overflow: "hidden" },
  icon: { width: 58, height: 66, alignItems: "center", justifyContent: "center" },
});
