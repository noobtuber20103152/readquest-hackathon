import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Animated, Easing, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { formatTime } from "@/lib/activity";
import { api } from "@/lib/api";
import { bad, good } from "@/lib/haptics";
import { t, tn } from "@/lib/i18n";
import { color, font, GAMES, themed } from "@/lib/theme";
import { celebrate } from "@/lib/sound";
import type { GameQueue, Outcome } from "@/lib/types";
import { Celebration, type Moment } from "../celebration";
import { Badges } from "../level";
import { ShareResult } from "../share-card";
import { Bar, Button, Icon, s, T } from "../ui";

export function Results({ outcome: o, onReplay }: { outcome: Outcome; onReplay: () => void }) {
  const chapterId = o.unlockedChapterId ?? o.chapterId;
  const { data: queue } = useQuery({ queryKey: ["queue", chapterId, "after", o.gameId], staleTime: 0, queryFn: () => api<GameQueue>("GET", `/chapters/${chapterId}/games/next`) });
  const [moments, setMoments] = useState(() => momentsOf(o));
  const [drop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    (o.won ? good : bad)();
    // The big moments bring their own sound.
    if (o.won && !momentsOf(o).length) celebrate("win");
    Animated.timing(drop, { toValue: 1, duration: 650, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
  }, [o, drop]);
  const next = queue?.next;
  const title = o.bookCompleted ? t("You finished the book") : o.chapterCompleted ? t("Chapter complete") : o.perfect ? t("A perfect game") : o.won ? t("Well played") : t("Not this time");
  const missed = o.reviews.filter((r) => !r.correct);
  const [hint] = missed;
  const left = o.winsNeeded - o.wins;
  const reread = (r: Outcome["reviews"][number]) => router.push({ pathname: "/read/[id]", params: { id: o.chapterId, prompt: r.explanation || r.prompt, answer: r.answer } });
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.page }}>
      <Animated.ScrollView contentContainerStyle={s.content}>
        <Animated.View style={[st.ribbon, { backgroundColor: o.won ? color.ribbon : color.soft, transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-260, 0] }) }] }]}>
          <T style={{ fontFamily: font.heavy, fontSize: 54, lineHeight: 70, color: "#FFFFFF" }}>{o.score}</T>
          <T style={{ color: "#FFFFFF" }}>{t("out of 100")}</T>
          <View style={st.notch} />
        </Animated.View>
        <T kind="title" style={{ textAlign: "center" }}>{title}</T>
        <T style={{ textAlign: "center", marginBottom: 20 }}>
          {o.won ? t("{game} in {time}, {n}% right.", { game: GAMES[o.gameType].name, time: formatTime(o.seconds), n: o.accuracy }) : t("Win this game to count it toward the chapter. The next puzzle will be a new one.")}
        </T>
        {o.awards.length ? (
          <View style={st.awards}>
            {o.awards.map((a) => <View key={a.label} style={st.award}><T>{t(a.label)}</T><T kind="strong">+{a.xp} XP</T></View>)}
            <View style={[st.award, { borderBottomWidth: 0 }]}><T kind="heading">{t("Total")}</T><T kind="heading">+{o.xpEarned} XP</T></View>
          </View>
        ) : o.won ? <T style={{ textAlign: "center", color: color.soft }}>{t("You've already earned the XP for this game, so this one was for practice.")}</T> : null}
        {o.won && left > 0 ? (
          <View style={{ marginTop: 18 }}>
            <Bar label="Chapter progress" value={(o.wins / o.winsNeeded) * 100} tint={color.leaf} />
            <T kind="strong" style={{ textAlign: "center", marginTop: 6 }}>{tn(left, "1 more win finishes this chapter.", "{n} more wins finish this chapter.")}</T>
          </View>
        ) : null}
        {!o.won && hint ? (
          <View style={st.hint}>
            <View style={{ flexDirection: "row", gap: 10, alignItems: "center", marginBottom: 6 }}><Icon name="lightbulb-on-outline" /><T kind="heading">{t("Before you try again")}</T></View>
            <T>{hint.prompt}</T>
            <T kind="strong">{hint.answer}</T>
            {hint.explanation && hint.explanation !== hint.prompt && hint.explanation !== hint.answer ? <T kind="small">{hint.explanation}</T> : null}
            <Button kind="plain" icon="book-open-variant" label="Read this part again" onPress={() => reread(hint)} style={{ marginTop: 12 }} />
          </View>
        ) : null}
        {o.achievements.length ? <><T kind="heading" style={s.section}>{t("New achievement")}</T><Badges items={o.achievements} /></> : null}
        <View style={{ gap: 10, marginTop: 24 }}>
          {!o.won ? <Button label="Try a new puzzle" onPress={onReplay} />
            : o.unlockedChapterId ? <Button label="Start reading" icon="book-open-variant" onPress={() => router.replace({ pathname: "/read/[id]", params: { id: chapterId } })} />
            : next ? <Button label={t("Next: {game}", { game: GAMES[next.type].name })} icon="play" onPress={() => router.replace({ pathname: "/play/[id]", params: { id: next.id } })} /> : null}
          {o.chapterCompleted ? <Button kind="plain" icon="map-marker-path" label="See the map" onPress={() => router.navigate("/map")} /> : <Button kind="plain" label="Back to the chapter" onPress={() => router.dismissTo({ pathname: "/chapter/[id]", params: { id: o.chapterId } })} />}
          {o.won ? <Button kind="quiet" label="Play again" onPress={onReplay} /> : null}
        </View>
        {o.won ? <View style={{ marginTop: 28 }}><ShareResult outcome={o} /></View> : null}
        {o.reviews.length ? (
          <>
            <T kind="heading" style={s.section}>{missed.length ? t("Worth another look") : t("What you covered")}</T>
            {(missed.length ? missed : o.reviews).map((r, i) => (
              <View key={i} style={st.review}>
                <Icon name={r.correct ? "check-circle" : "bookmark-outline"} tint={r.correct ? color.leaf : color.ribbon} />
                <View style={{ flex: 1 }}>
                  <T>{r.prompt}</T>
                  <T kind="strong">{r.answer}</T>
                  {r.explanation && r.explanation !== r.prompt && r.explanation !== r.answer ? <T kind="small">{r.explanation}</T> : null}
                  {r.page ? <T kind="small">{t("Page {n}", { n: r.page })}</T> : null}
                  {!r.correct ? <Button kind="quiet" label="See it in the chapter" onPress={() => reread(r)} style={{ minHeight: 44, alignSelf: "flex-start", paddingHorizontal: 0 }} /> : null}
                </View>
              </View>
            ))}
          </>
        ) : null}
      </Animated.ScrollView>
      {moments.length ? <Celebration moments={moments} onDone={() => setMoments([])} /> : null}
    </SafeAreaView>
  );
}
/** What deserves the whole screen, in the order it happened. */
function momentsOf(o: Outcome): Moment[] {
  if (!o.won) return [];
  return [
    ...(o.perfect ? [{ sound: "perfect", icon: "star", title: t("A perfect game"), body: t("Not one mistake in {game}.", { game: GAMES[o.gameType].name }) } as const] : []),
    ...(o.bookCompleted ? [{ sound: "open", icon: "trophy", title: t("You finished the book"), body: t("Every chapter is done. Go back for more stars whenever you like.") } as const]
      : o.unlockedChapterId ? [{ sound: "open", icon: "lock-open-variant", title: t("The next chapter is open"), body: t("You finished this one. Its other games stay here if you want more stars.") } as const] : []),
    ...(o.leveledUp ? [{ sound: "level", icon: "trophy", number: o.level, title: t("You reached level {n}", { n: o.level }), body: t("Every chapter you read and play takes you further.") } as const] : []),
  ];
}
const st = themed(() => ({
  ribbon: { alignSelf: "center", width: 150, height: 176, marginTop: -8, marginBottom: 14, alignItems: "center", paddingTop: 30 },
  notch: { position: "absolute", bottom: 0, width: 0, height: 0, borderLeftWidth: 75, borderRightWidth: 75, borderBottomWidth: 34, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: color.page },
  hint: { backgroundColor: color.goldPale, borderRadius: 14, padding: 16 },
  awards: { backgroundColor: color.card, borderRadius: 12, paddingHorizontal: 16 },
  award: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: color.line },
  review: { flexDirection: "row", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.line },
}));
