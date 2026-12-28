import { useState } from "react";
import { Pressable, View } from "react-native";
import { Bar, Pending, s, Screen, T } from "@/components/ui";
import { formatDuration } from "@/lib/activity";
import { appLanguage, t, tn } from "@/lib/i18n";
import { useAnalytics } from "@/lib/queries";
import { color, themed } from "@/lib/theme";
import type { ConceptStat } from "@/lib/types";

export default function Stats() {
  const { data, error, refetch } = useAnalytics();
  const [range, setRange] = useState<7 | 28>(7);
  if (!data) return <Screen back><Pending error={error} retry={refetch} /></Screen>;
  const days = data.days.slice(-range);
  const top = Math.max(1, ...days.map((d) => d.xp));
  const sum = (k: "games" | "xp" | "minutes" | "correct" | "incorrect") => days.reduce((n, d) => n + d[k], 0);
  const answered = sum("correct") + sum("incorrect");
  const p = data.profile;
  const facts: [string, string][] = [
    ["XP earned", String(sum("xp"))], ["Games finished", String(sum("games"))], ["Reading and listening", formatDuration(sum("minutes") * 60)],
    ["Accuracy", answered ? `${Math.round((sum("correct") / answered) * 100)}%` : t("None yet")], ["Chapters done, all time", String(p.stats.chaptersCompleted)], ["Longest streak", tn(p.longestStreak, "1 day", "{n} days")],
  ];
  return (
    <Screen back title="Your statistics" refresh={refetch}>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 20 }}>
        {([7, 28] as const).map((r) => (
          <Pressable key={r} accessibilityRole="button" accessibilityState={{ selected: r === range }} onPress={() => setRange(r)} style={[st.tab, r === range && { backgroundColor: color.ink }]}>
            <T kind="strong" style={{ color: r === range ? color.onInk : color.ink }}>{r === 7 ? t("This week") : t("Four weeks")}</T>
          </Pressable>
        ))}
      </View>
      <T kind="strong">{t("XP each day")}</T>
      <View style={st.chart} accessible accessibilityLabel={`${t("XP each day")}: ${days.map((d) => `${d.day} ${d.xp}`).join(", ")}`}>
        {days.map((d) => (
          <View key={d.day} style={{ flex: 1, alignItems: "center", justifyContent: "flex-end" }}>
            {range === 7 && d.xp ? <T kind="small" style={{ fontSize: 12 }}>{d.xp}</T> : null}
            <View style={{ width: range === 7 ? "60%" : "76%", height: d.xp ? Math.max(4, (d.xp / top) * 110) : 3, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: d.xp ? color.ribbon : color.line }} />
            {range === 7 ? <T kind="small" style={{ fontSize: 12 }}>{new Date(`${d.day}T12:00:00`).toLocaleDateString(appLanguage(), { weekday: "short" })}</T> : null}
          </View>
        ))}
      </View>
      <View style={{ marginTop: 16 }}>{facts.map(([label, value]) => <View key={label} style={st.fact}><T>{t(label)}</T><T kind="strong">{value}</T></View>)}</View>
      <Concepts title="Needs revision" items={data.needsRevision} tint={color.ribbon} empty="Nothing to revise. Ideas you miss more than once show up here." />
      <Concepts title="What you know best" items={data.strongest} tint={color.leaf} empty="Win a few games to see your strongest ideas." />
    </Screen>
  );
}
const Concepts = ({ title, items, tint, empty }: { title: string; items: ConceptStat[]; tint: string; empty: string }) => (
  <>
    <T kind="heading" style={s.section}>{t(title)}</T>
    {items.length ? items.map((c) => (
      <View key={c.chapterId + c.name} style={{ marginBottom: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}><T kind="strong" style={{ flex: 1 }}>{c.name[0].toUpperCase() + c.name.slice(1).toLowerCase()}</T><T>{t("{n}% right", { n: c.accuracy })}</T></View>
        <Bar label={c.name} value={c.accuracy} tint={tint} height={7} />
        <T kind="small">{c.chapterTitle}</T>
      </View>
    )) : <T style={{ color: color.soft }}>{t(empty)}</T>}
  </>
);
const st = themed(() => ({
  tab: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, justifyContent: "center", backgroundColor: color.card },
  chart: { flexDirection: "row", height: 160, borderBottomWidth: 0, marginTop: 8, gap: 2 },
  fact: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: color.line },
}));
