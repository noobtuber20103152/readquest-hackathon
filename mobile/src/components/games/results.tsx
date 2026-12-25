import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { formatTime } from "@/lib/activity";
import { api } from "@/lib/api";
import { bad, good } from "@/lib/haptics";
import { color, font, GAMES } from "@/lib/theme";
import type { GameQueue, Outcome } from "@/lib/types";
import { Badges } from "../level";
import { Button, Icon, s, T } from "../ui";

export function Results({ outcome: o, onReplay }: { outcome: Outcome; onReplay: () => void }) {
  const chapterId = o.unlockedChapterId ?? o.chapterId;
  const { data: queue } = useQuery({ queryKey: ["queue", chapterId, "after", o.gameId], staleTime: 0, queryFn: () => api<GameQueue>("GET", `/chapters/${chapterId}/games/next`) });
  const [drop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    (o.won ? good : bad)();
    Animated.timing(drop, { toValue: 1, duration: 650, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
  }, [o.won, drop]);
  const next = queue?.next;
  const title = o.bookCompleted ? "You finished the book" : o.chapterCompleted ? "Chapter complete" : o.perfect ? "A perfect game" : o.won ? "Well played" : "Not this time";
  const missed = o.reviews.filter((r) => !r.correct);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.page }}>
      <Animated.ScrollView contentContainerStyle={s.content}>
        <Animated.View style={[st.ribbon, { backgroundColor: o.won ? color.ribbon : color.soft, transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-260, 0] }) }] }]}>
          <T style={{ fontFamily: font.heavy, fontSize: 54, lineHeight: 70, color: "#FFFFFF" }}>{o.score}</T>
          <T style={{ color: "#FFFFFF" }}>out of 100</T>
          <View style={st.notch} />
        </Animated.View>
        <T kind="title" style={{ textAlign: "center" }}>{title}</T>
        <T style={{ textAlign: "center", marginBottom: 20 }}>
          {o.won ? `${GAMES[o.gameType].name} in ${formatTime(o.seconds)}, ${o.accuracy}% right.` : "Win this game to count it toward the chapter. The next puzzle will be a new one."}
        </T>
        {o.awards.length ? (
          <View style={st.awards}>
            {o.awards.map((a) => <View key={a.label} style={st.award}><T>{a.label}</T><T kind="strong">+{a.xp} XP</T></View>)}
            <View style={[st.award, { borderBottomWidth: 0 }]}><T kind="heading">Total</T><T kind="heading">+{o.xpEarned} XP</T></View>
          </View>
        ) : o.won ? <T style={{ textAlign: "center", color: color.soft }}>You&apos;ve already earned the XP for this game, so this one was for practice.</T> : null}
        {o.leveledUp ? <T kind="heading" style={{ textAlign: "center", marginTop: 16 }}>You reached level {o.level}</T> : null}
        {o.unlockedChapterId ? <T kind="heading" style={{ textAlign: "center", marginTop: 16 }}>The next chapter is open</T> : null}
        {o.achievements.length ? <><T kind="heading" style={s.section}>New achievement</T><Badges items={o.achievements} /></> : null}
        <View style={{ gap: 10, marginTop: 24 }}>
          {!o.won ? <Button label="Try a new puzzle" onPress={onReplay} /> : next ? <Button label={`Next: ${GAMES[next.type].name}`} icon="play" onPress={() => router.replace({ pathname: "/play/[id]", params: { id: next.id } })} /> : null}
          {o.chapterCompleted ? <Button kind="plain" icon="map-marker-path" label="See the map" onPress={() => router.navigate("/map")} /> : <Button kind="plain" label="Back to the chapter" onPress={() => router.dismissTo({ pathname: "/chapter/[id]", params: { id: o.chapterId } })} />}
          {o.won ? <Button kind="quiet" label="Play again" onPress={onReplay} /> : null}
        </View>
        {o.reviews.length ? (
          <>
            <T kind="heading" style={s.section}>{missed.length ? "Worth another look" : "What you covered"}</T>
            {(missed.length ? missed : o.reviews).map((r, i) => (
              <View key={i} style={st.review}>
                <Icon name={r.correct ? "check-circle" : "bookmark-outline"} tint={r.correct ? color.leaf : color.ribbon} />
                <View style={{ flex: 1 }}>
                  <T>{r.prompt}</T>
                  <T kind="strong">{r.answer}</T>
                  {r.explanation && r.explanation !== r.prompt && r.explanation !== r.answer ? <T kind="small">{r.explanation}</T> : null}
                  {r.page ? <T kind="small">Page {r.page}</T> : null}
                </View>
              </View>
            ))}
          </>
        ) : null}
      </Animated.ScrollView>
    </SafeAreaView>
  );
}
const st = StyleSheet.create({
  ribbon: { alignSelf: "center", width: 150, height: 176, marginTop: -8, marginBottom: 14, alignItems: "center", paddingTop: 30 },
  notch: { position: "absolute", bottom: 0, width: 0, height: 0, borderLeftWidth: 75, borderRightWidth: 75, borderBottomWidth: 34, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: color.page },
  awards: { backgroundColor: color.card, borderRadius: 12, paddingHorizontal: 16 },
  award: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: color.line },
  review: { flexDirection: "row", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.line },
});
