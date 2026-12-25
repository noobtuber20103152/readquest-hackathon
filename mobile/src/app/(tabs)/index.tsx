import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { BookRow } from "@/components/book-row";
import { Badges, Level } from "@/components/level";
import { QuestList } from "@/components/quest-list";
import { Button, Empty, Pending, s, Screen, T } from "@/components/ui";
import { UploadButton } from "@/components/upload";
import { formatDuration } from "@/lib/activity";
import { useDashboard } from "@/lib/queries";
import { color, GAMES } from "@/lib/theme";

export default function Home() {
  const { data, error, refetch } = useDashboard();
  if (!data) return <Screen><Pending error={error} retry={refetch} /></Screen>;
  const { profile, adventure, continueReading, dailyQuest, recentAchievements } = data;
  const next = adventure?.next ? GAMES[adventure.next.type] : null;
  const st1 = profile.stats;
  const stats: [string, string][] = [
    ["Books", String(st1.booksUploaded)], ["Chapters done", String(st1.chaptersCompleted)], ["Games played", String(st1.gamesPlayed)], ["Games won", String(st1.gamesWon)],
    ["Time reading", formatDuration(st1.readingSeconds)], ["Time listening", formatDuration(st1.listeningSeconds)],
  ];
  return (
    <Screen refresh={refetch} title={`Hello, ${profile.displayName.split(" ")[0]}`}>
      <Level profile={profile} />
      {!continueReading.length ? (
        <Empty icon="book-plus-outline" title="Add your first book" action={<UploadButton />}>Choose a PDF, Word document or text file, or photograph some pages. It becomes chapters full of games.</Empty>
      ) : (
        <>
          {adventure && next ? (
            <View style={[st.card, { backgroundColor: next.cloth }]}>
              <T kind="small" style={{ color: next.text }} numberOfLines={1}>{adventure.documentTitle}, chapter {adventure.chapterNumber}</T>
              <T kind="title" style={{ color: next.text, marginTop: 2 }}>{adventure.chapterTitle}</T>
              <T style={{ color: next.text, marginBottom: 14 }}>Next up is {next.name}. {next.goal}.</T>
              <Button kind="plain" icon="play" label={`Play ${next.name}`} onPress={() => router.push({ pathname: "/play/[id]", params: { id: adventure.next!.id } })} />
            </View>
          ) : null}
          {adventure ? <Button kind="quiet" icon="map-marker-path" label="Continue your adventure" onPress={() => router.navigate("/map")} style={{ marginTop: 6 }} /> : null}
          {dailyQuest.tasks.length ? <><T kind="heading" style={s.section}>Daily quest</T><QuestList tasks={dailyQuest.tasks} /></> : null}
          <T kind="heading" style={s.section}>Continue reading</T>
          {continueReading.slice(0, 3).map((d) => <BookRow key={d.id} doc={d} />)}
          <Button kind="quiet" label="See my library" onPress={() => router.navigate("/library")} />
          <T kind="heading" style={s.section}>Your reading so far</T>
          <View style={st.stats}>
            {stats.map(([label, value]) => <View key={label} accessible style={st.stat}><T kind="heading">{value}</T><T kind="small">{label}</T></View>)}
          </View>
          {recentAchievements.length ? <><T kind="heading" style={s.section}>Recent achievements</T><Badges items={recentAchievements} /></> : null}
        </>
      )}
    </Screen>
  );
}
const st = StyleSheet.create({
  card: { marginTop: 24, padding: 20, borderRadius: 16, borderTopLeftRadius: 4, borderBottomLeftRadius: 4, borderLeftWidth: 10, borderLeftColor: "rgba(27,42,74,0.35)" },
  stats: { flexDirection: "row", flexWrap: "wrap", backgroundColor: color.card, borderRadius: 12, paddingVertical: 6 },
  stat: { width: "33.33%", paddingHorizontal: 14, paddingVertical: 10 },
});
