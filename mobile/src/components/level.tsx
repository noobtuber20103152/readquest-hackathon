import { StyleSheet, View } from "react-native";
import { color, font } from "@/lib/theme";
import type { Achievement, Profile } from "@/lib/types";
import { Bar, Icon, T } from "./ui";

export function Level({ profile: p }: { profile: Profile }) {
  const span = p.nextLevelAt - p.levelStart;
  return (
    <View style={st.level}>
      <View style={st.shield}><T style={{ fontFamily: font.heavy, fontSize: 24, lineHeight: 32, color: color.ink }}>{p.level}</T></View>
      <View style={{ flex: 1 }}>
        <T kind="strong">Level {p.level}</T>
        <Bar label="Progress to next level" value={((p.totalXP - p.levelStart) / span) * 100} tint={color.gold} />
        <T kind="small" style={{ marginTop: 2 }}>{p.nextLevelAt - p.totalXP} XP to level {p.level + 1}</T>
      </View>
      <View style={{ alignItems: "center" }} accessible accessibilityLabel={`${p.streak} day streak`}>
        <Icon name="fire" size={32} tint={p.activeToday ? color.ribbon : color.soft} />
        <T kind="strong" style={{ fontSize: 15, lineHeight: 18 }}>{p.streak} {p.streak === 1 ? "day" : "days"}</T>
      </View>
    </View>
  );
}
export const Badges = ({ items }: { items: Achievement[] }) => (
  <View style={{ gap: 12 }}>
    {items.map((a) => (
      <View key={a.id} accessible accessibilityLabel={`${a.title}. ${a.description}. ${a.unlockedAt === null ? "Not earned yet" : "Earned"}`} style={{ flexDirection: "row", gap: 14, alignItems: "center", opacity: a.unlockedAt === null ? 0.55 : 1 }}>
        <View style={[st.badge, a.unlockedAt === null && { backgroundColor: color.line }]}><Icon name={a.unlockedAt === null ? "lock" : "medal"} size={26} /></View>
        <View style={{ flex: 1 }}><T kind="strong">{a.title}</T><T kind="small">{a.description}</T></View>
      </View>
    ))}
  </View>
);
const st = StyleSheet.create({
  level: { flexDirection: "row", alignItems: "center", gap: 14 },
  shield: { width: 52, height: 58, borderRadius: 12, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, backgroundColor: color.gold, alignItems: "center", justifyContent: "center" },
  badge: { width: 48, height: 48, borderRadius: 24, backgroundColor: color.gold, alignItems: "center", justifyContent: "center" },
});
