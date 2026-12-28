import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { BookRow } from "@/components/book-row";
import { Level } from "@/components/level";
import { QuestList } from "@/components/quest-list";
import { Bar, Button, Empty, Icon, Pending, s, Screen, T } from "@/components/ui";
import { SampleButton, UploadButton } from "@/components/upload";
import { t, tn } from "@/lib/i18n";
import { useDashboard } from "@/lib/queries";
import { color, GAMES, themed } from "@/lib/theme";
import type { Dashboard } from "@/lib/types";

export default function Home() {
  const { data, error, refetch } = useDashboard();
  if (!data) return <Screen><Pending error={error} retry={refetch} /></Screen>;
  const { profile, adventure, continueReading, dailyQuest, revision } = data;
  const done = dailyQuest.tasks.filter((q) => q.done).length;
  return (
    <Screen refresh={refetch} title={t("Hello, {name}", { name: profile.displayName.split(" ")[0] })}>
      <Level profile={profile} />
      {!continueReading.length ? (
        <Empty icon="book-plus-outline" title="Add your first book" action={<View style={{ alignSelf: "stretch" }}><UploadButton /><SampleButton /></View>}>Choose a PDF, Word document or text file, or photograph some pages. It becomes chapters full of games.</Empty>
      ) : (
        <>
          {adventure ? <Continue adventure={adventure} /> : null}
          {revision?.count ? (
            <Pressable accessibilityRole="button" onPress={() => router.push("/revise")} style={({ pressed }) => [st.revise, pressed && { opacity: 0.7 }]}>
              <Icon name="lightbulb-on-outline" size={30} tint={color.ink} />
              <View style={{ flex: 1 }}>
                <T kind="strong">{t("Revise in 2 minutes")}</T>
                <T kind="small" numberOfLines={1}>{revision.ideas.map((i) => i[0].toUpperCase() + i.slice(1).toLowerCase()).join(", ")}</T>
              </View>
              <Icon name="chevron-right" tint={color.soft} size={26} />
            </Pressable>
          ) : null}
          {dailyQuest.tasks.length ? (
            <>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
                <T kind="heading" style={s.section}>{t("Today's quest")}</T>
                <T kind="small">{done === dailyQuest.tasks.length ? t("All done for today") : t("{n} of {of} done", { n: done, of: dailyQuest.tasks.length })}</T>
              </View>
              <QuestList tasks={dailyQuest.tasks} />
            </>
          ) : null}
          <T kind="heading" style={s.section}>{t("Your books")}</T>
          {continueReading.slice(0, 3).map((d) => <BookRow key={d.id} doc={d} />)}
          <Button kind="quiet" label="See my library" onPress={() => router.navigate("/library")} />
        </>
      )}
    </Screen>
  );
}

/** The one thing to do next: read a chapter that hasn't been opened, or play the next game of one that has. */
function Continue({ adventure: a }: { adventure: NonNullable<Dashboard["adventure"]> }) {
  const next = a.started && a.next ? GAMES[a.next.type] : null;
  const [cloth, ink] = next ? [next.cloth, next.text] : [GAMES.millionaire.cloth, "#FFFFFF"];
  const line = a.finished ? t("You've finished this chapter. Play the rest for stars.") : next ? tn(a.gamesNeeded - a.wins, "1 more win finishes this chapter.", "{n} more wins finish this chapter.") : t("Read it first, then win {n} games.", { n: a.gamesNeeded });
  const go = () => {
    if (next) router.push({ pathname: "/play/[id]", params: { id: a.next!.id } });
    else if (a.started) router.push({ pathname: "/chapter/[id]", params: { id: a.chapterId } });
    else router.push({ pathname: "/read/[id]", params: { id: a.chapterId } });
  };
  return (
    <View style={[st.card, { backgroundColor: cloth }]}>
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/chapter/[id]", params: { id: a.chapterId } })}>
        <T kind="small" style={{ color: ink }} numberOfLines={1}>{t("{book}, chapter {n}", { book: a.documentTitle, n: a.chapterNumber })}{a.sample ? ` (${t("sample book")})` : ""}</T>
        <T kind="title" style={{ color: ink, marginTop: 2 }}>{a.chapterTitle}</T>
        <T style={{ color: ink, marginBottom: 12 }}>{line}</T>
        {a.started && !a.finished ? <Bar label="Chapter progress" value={(a.wins / a.gamesNeeded) * 100} tint={ink === "#FFFFFF" ? color.gold : color.ribbon} /> : null}
      </Pressable>
      <Button kind="plain" icon={next ? "play" : "book-open-variant"} label={next ? t("Continue: {game}", { game: next.name }) : a.started ? "Continue" : "Start reading"} onPress={go} style={{ marginTop: 14, minHeight: 58 }} />
    </View>
  );
}
const st = themed(() => ({
  card: { marginTop: 24, padding: 20, borderRadius: 16, borderTopLeftRadius: 4, borderBottomLeftRadius: 4, borderLeftWidth: 10, borderLeftColor: "rgba(27,42,74,0.35)" },
  revise: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: color.goldPale, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, marginTop: 16 },
}));
