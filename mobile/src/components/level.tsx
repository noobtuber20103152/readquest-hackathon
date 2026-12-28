import { View } from "react-native";
import { t, tn } from "@/lib/i18n";
import { color, font, themed } from "@/lib/theme";
import type { Achievement, Profile } from "@/lib/types";
import { Bar, Icon, T } from "./ui";

export function Level({ profile: p }: { profile: Profile }) {
  const span = p.nextLevelAt - p.levelStart;
  return (
    <View style={st.level}>
      <View style={st.shield}><T style={{ fontFamily: font.heavy, fontSize: 24, lineHeight: 32, color: color.onGold }}>{p.level}</T></View>
      <View style={{ flex: 1 }}>
        <T kind="strong">{t("Level {n}", { n: p.level })}</T>
        <Bar label="Progress to next level" value={((p.totalXP - p.levelStart) / span) * 100} tint={color.gold} />
        <T kind="small" style={{ marginTop: 2 }}>{t("{n} XP to level {level}", { n: p.nextLevelAt - p.totalXP, level: p.level + 1 })}</T>
      </View>
      <View style={{ alignItems: "center" }} accessible accessibilityLabel={tn(p.streak, "1 day streak", "{n} day streak")}>
        <Icon name="fire" size={32} tint={p.activeToday ? color.ribbon : color.soft} />
        <T kind="strong" style={{ fontSize: 15, lineHeight: 18 }}>{tn(p.streak, "1 day", "{n} days")}</T>
      </View>
    </View>
  );
}
export const Badges = ({ items }: { items: Achievement[] }) => (
  <View style={{ gap: 12 }}>
    {items.map((a) => (
      <View key={a.id} accessible accessibilityLabel={`${t(a.title)}. ${t(a.description)}. ${a.unlockedAt === null ? t("Not earned yet") : t("Earned")}`} style={{ flexDirection: "row", gap: 14, alignItems: "center", opacity: a.unlockedAt === null ? 0.55 : 1 }}>
        <View style={[st.badge, a.unlockedAt === null && { backgroundColor: color.line }]}><Icon name={a.unlockedAt === null ? "lock" : "medal"} size={26} tint={a.unlockedAt === null ? color.ink : color.onGold} /></View>
        <View style={{ flex: 1 }}><T kind="strong">{t(a.title)}</T><T kind="small">{t(a.description)}</T></View>
      </View>
    ))}
  </View>
);
const st = themed(() => ({
  level: { flexDirection: "row", alignItems: "center", gap: 14 },
  shield: { width: 52, height: 58, borderRadius: 12, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, backgroundColor: color.gold, alignItems: "center", justifyContent: "center" },
  badge: { width: 48, height: 48, borderRadius: 24, backgroundColor: color.gold, alignItems: "center", justifyContent: "center" },
}));
