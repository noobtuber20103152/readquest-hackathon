import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { t } from "@/lib/i18n";
import { color, GAMES, themed } from "@/lib/theme";
import type { QuestTask } from "@/lib/types";
import { Icon, T } from "./ui";

export const QuestList = ({ tasks }: { tasks: QuestTask[] }) => (
  <View style={{ gap: 10 }}>
    {tasks.map((q) => {
      const g = GAMES[q.gameType];
      return (
        <Pressable key={q.gameId} accessibilityRole="button" accessibilityLabel={`${g.name}, ${q.chapterTitle}${q.done ? `, ${t("done")}` : ""}`} onPress={() => router.push({ pathname: "/play/[id]", params: { id: q.gameId } })}
          style={({ pressed }) => [st.task, pressed && { opacity: 0.7 }]}>
          <View style={[st.icon, { backgroundColor: g.cloth }]}><Icon name={g.icon} tint={g.text} size={26} /></View>
          <View style={{ flex: 1 }}>
            <T kind="strong">{g.name}</T>
            <T kind="small" numberOfLines={1}>{q.reason === "revision" ? t("Revise {chapter}", { chapter: q.chapterTitle }) : q.chapterTitle}</T>
          </View>
          <Icon name={q.done ? "check-circle" : "chevron-right"} tint={q.done ? color.leaf : color.soft} size={26} />
        </Pressable>
      );
    })}
  </View>
);
const st = themed(() => ({
  task: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: color.card, borderRadius: 12, paddingRight: 12, overflow: "hidden" },
  icon: { width: 58, height: 66, alignItems: "center", justifyContent: "center" },
}));
