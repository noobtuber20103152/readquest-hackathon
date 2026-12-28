import { useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { LanguageList, LanguageSheet } from "@/components/language-list";
import { Shelf } from "@/components/shelf";
import { Bar, Button, Empty, Icon, IconButton, Notice, Pending, s, Screen, T } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { t, tn } from "@/lib/i18n";
import { bookLanguageChanged, queryClient, useChapter, useQueue } from "@/lib/queries";
import { color, GAMES, themed } from "@/lib/theme";
import type { ChapterDetail, GameType } from "@/lib/types";

const NOTES = { none: "", ready: "Ready", working: "Being made", failed: "Didn't finish" } as const;

export default function Chapter() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: c, error, refetch } = useChapter(id);
  const queue = useQueue(id, !!c && c.status !== "locked");
  const [open, setOpen] = useState<string | null>(null);
  const regenerate = useMutation({ mutationFn: () => api<ChapterDetail>("POST", `/chapters/${id}/games/generate`), onSuccess: (d) => queryClient.setQueryData(["chapter", id], d) });
  const [choosing, setChoosing] = useState(false);
  const speak = useMutation({
    mutationFn: (language: string) => api<ChapterDetail>("POST", `/chapters/${id}/games/language`, { language }),
    onSuccess: (d) => { queryClient.setQueryData(["chapter", id], d); bookLanguageChanged(); },
  });
  const making = c?.language.status === "working";
  // The next game depends on which games the new language has.
  useEffect(() => { if (!making) queryClient.invalidateQueries({ queryKey: ["queue", id] }); }, [making, id]);
  if (!c) return <Screen back><Pending error={error} retry={refetch} /></Screen>;
  if (c.status === "locked") return <Screen back><T kind="title">{c.title}</T><Empty icon="lock" title="This chapter is locked">Win a few more games in the chapter before this one to open it.</Empty></Screen>;
  const lang = c.language;
  const language = lang.languages.find((l) => l.code === lang.current)?.nativeName ?? "";
  const translated = lang.current !== lang.original;
  const next = queue.data?.next;
  const playable = c.games.filter((g) => g.status === "ready");
  const missing = c.games.filter((g) => g.status === "unavailable").length;
  const fresh = c.games.filter((g) => g.status === "pending").length;
  const won = playable.filter((g) => g.completed).length;
  const finished = c.status === "completed";
  const play = (gameId: string) => router.push({ pathname: "/play/[id]", params: { id: gameId } });
  const read = () => router.push({ pathname: "/read/[id]", params: { id } });
  // Reading comes first. After that, or once a game is won, playing does.
  const readFirst = c.readPercent === null && !c.wins;
  return (
    <Screen back refresh={() => Promise.all([refetch(), queue.refetch()])} right={<IconButton name="translate" label={t("Language: {language}", { language })} disabled={speak.isPending} onPress={() => setChoosing(true)} />}>
      <T kind="small">{t("Chapter {n}", { n: c.chapterNumber })}{c.startPage ? `, ${t("pages {from} to {to}", { from: c.startPage, to: c.endPage ?? c.startPage })}` : ""}</T>
      <T kind="title" style={{ marginBottom: 14 }}>{c.title}</T>
      {speak.error ? <Notice>{messageOf(speak.error)}</Notice> : null}

      <View style={st.step}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Icon name={c.readPercent !== null && c.readPercent >= 90 ? "check-circle" : "book-open-variant"} tint={c.readPercent !== null && c.readPercent >= 90 ? color.leaf : color.ink} />
          <T kind="strong" style={{ flex: 1 }}>{t("Read the chapter")}</T>
          <T kind="small">{c.readPercent ? t("{n}% read", { n: c.readPercent }) : t("{n} min", { n: c.estimatedReadingTime })}</T>
        </View>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
          <Button kind={readFirst ? "primary" : "plain"} label={c.readPercent ? "Keep reading" : "Read"} onPress={read} style={{ flex: 1 }} />
          <Button kind="plain" icon="headphones" label="Listen" onPress={() => router.push({ pathname: "/listen/[id]", params: { id } })} style={{ flex: 1 }} />
        </View>
      </View>

      {lang.status === "working" ? (
        <View style={st.step}>
          <T kind="strong" style={{ marginBottom: 8 }}>{t("Making the games in {language}", { language })}</T>
          <Bar label="Making the games" value={lang.progress} tint={color.gold} />
          <T kind="small" style={{ marginTop: 6 }}>{t("{n}% done. You can read while you wait.", { n: lang.progress })}</T>
        </View>
      ) : lang.status === "failed" ? (
        <View style={st.step}>
          <Notice>{lang.error ?? "The games couldn't be made in this language."}</Notice>
          <Button label="Try again" busy={regenerate.isPending} onPress={() => regenerate.mutate()} />
        </View>
      ) : (
        <>
          <View style={st.step}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <Icon name={finished ? "check-circle" : "trophy-outline"} tint={finished ? color.leaf : color.ink} />
              <T kind="strong" style={{ flex: 1 }}>{finished ? t("Chapter complete") : t("Win {n} games to finish", { n: c.gamesNeeded })}</T>
              {finished ? <View style={{ flexDirection: "row" }} accessible accessibilityLabel={t("{n} of 3 stars", { n: c.stars })}>{[1, 2, 3].map((n) => <Icon key={n} name={n <= c.stars ? "star" : "star-outline"} tint={color.gold} />)}</View>
                : <T kind="small">{t("{n} of {of}", { n: Math.min(c.wins, c.gamesNeeded), of: c.gamesNeeded })}</T>}
            </View>
            {finished ? <T kind="small">{c.stars === 3 ? t("Every game won perfectly.") : c.stars === 2 ? t("Win them all perfectly for the third star.") : t("Win every game for the second star.")}</T> : <Bar label="Chapter progress" value={c.completionPercentage} tint={color.leaf} />}
            {next ? <NextGame type={next.type} onPress={() => play(next.id)} /> : null}
          </View>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
            <T kind="heading" style={s.section}>{t("All the games")}</T>
            <T kind="small">{t("{n} of {of} won", { n: won, of: playable.length })}</T>
          </View>
          <Shelf games={c.games} order={queue.data?.order.map((o) => o.type)} next={next?.type} onOpen={(g) => (g.status === "ready" ? play(g.id) : regenerate.mutate())} />
          {regenerate.error ? <Notice>{messageOf(regenerate.error)}</Notice> : null}
          {fresh ? (
            <View style={{ marginTop: 18 }}>
              <T kind="small">{tn(fresh, "A new game can be added to this chapter. It takes a minute or two.", "{n} new games can be added to this chapter. It takes a minute or two.")}</T>
              <Button kind="plain" icon="plus" label={c.regenerating ? "Adding" : "Add new games"} busy={c.regenerating || regenerate.isPending} onPress={() => regenerate.mutate()} style={{ marginTop: 8 }} />
            </View>
          ) : missing ? (
            <View style={{ marginTop: 18 }}>
              <T kind="small">{translated ? tn(missing, "One game isn't available in {language} yet.", "{n} games aren't available in {language} yet.", { language }) : tn(missing, "One game isn't available, because this chapter didn't offer enough material.", "{n} games aren't available, because this chapter didn't offer enough material.")}</T>
              <Button kind="quiet" label={c.regenerating ? "Trying again" : "Try making it again"} busy={c.regenerating || regenerate.isPending} onPress={() => regenerate.mutate()} />
            </View>
          ) : null}
        </>
      )}

      <T kind="heading" style={s.section}>{t("Summary")}</T>
      <T>{c.summary}</T>
      <T kind="heading" style={s.section}>{t("Key ideas")}</T>
      {c.keyConcepts.map((k) => (
        <Pressable key={k.name} accessibilityRole="button" accessibilityState={{ expanded: open === k.name }} onPress={() => setOpen(open === k.name ? null : k.name)} style={{ paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: color.line }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <T kind="strong" style={{ flex: 1 }}>{k.name[0].toUpperCase() + k.name.slice(1)}</T>
            <Icon name={open === k.name ? "chevron-up" : "chevron-down"} tint={color.soft} />
          </View>
          {open === k.name ? <T style={{ marginTop: 4 }}>{k.explanation}{k.page ? ` (${t("page {n}", { n: k.page })})` : ""}</T> : null}
        </Pressable>
      ))}
      <LanguageSheet visible={choosing} onClose={() => setChoosing(false)}>
        <LanguageList original={lang.original} selected={lang.current} languages={lang.languages.map((l) => ({ ...l, note: l.code === lang.original ? "" : NOTES[l.status] }))}
          about="This book's text, audio and games will use it. A new language takes a few minutes for each chapter, and the games you've won still count."
          onChoose={(code) => { setChoosing(false); if (code !== lang.current) speak.mutate(code); }} />
      </LanguageSheet>
    </Screen>
  );
}
function NextGame({ type, onPress }: { type: GameType; onPress: () => void }) {
  const g = GAMES[type];
  return (
    <View style={[st.next, { backgroundColor: g.cloth }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Icon name={g.icon} size={44} tint={g.text} />
        <View style={{ flex: 1 }}>
          <T kind="title" style={{ color: g.text, fontSize: 26, lineHeight: 34 }}>{g.name}</T>
          <T style={{ color: g.text }}>{t(g.goal)}</T>
        </View>
      </View>
      <Button kind="plain" icon="play" label="Play next" onPress={onPress} style={{ marginTop: 14 }} />
    </View>
  );
}
const st = themed(() => ({
  step: { backgroundColor: color.card, borderRadius: 14, padding: 16, marginBottom: 12 },
  next: { marginTop: 14, padding: 16, borderRadius: 12, borderTopLeftRadius: 4, borderBottomLeftRadius: 4, borderLeftWidth: 8, borderLeftColor: "rgba(27,42,74,0.35)" },
}));
