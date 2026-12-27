import { useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { LanguageList, LanguageSheet } from "@/components/language-list";
import { Shelf } from "@/components/shelf";
import { Bar, Button, Empty, Icon, Notice, Pending, s, Screen, T } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { queryClient, refreshProgress, useChapter, useQueue } from "@/lib/queries";
import { color, GAMES } from "@/lib/theme";
import type { ChapterDetail } from "@/lib/types";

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
    onSuccess: (d) => { queryClient.setQueryData(["chapter", id], d); refreshProgress(); },
  });
  const making = c?.language.status === "working";
  // The next game depends on which games the new language has.
  useEffect(() => { if (!making) queryClient.invalidateQueries({ queryKey: ["queue", id] }); }, [making, id]);
  if (!c) return <Screen back><Pending error={error} retry={refetch} /></Screen>;
  if (c.status === "locked") return <Screen back title={c.title}><Empty icon="lock" title="This chapter is locked">Win every game in the chapter before it to open this one.</Empty></Screen>;
  const lang = c.language;
  const language = lang.languages.find((l) => l.code === lang.current)?.name ?? "";
  const translated = lang.current !== lang.original;
  const next = queue.data?.next;
  const playable = c.games.filter((g) => g.status === "ready");
  const missing = c.games.filter((g) => g.status === "unavailable").length;
  const fresh = c.games.filter((g) => g.status === "pending").length;
  const done = playable.filter((g) => g.completed).length;
  const play = (gameId: string) => router.push({ pathname: "/play/[id]", params: { id: gameId } });
  return (
    <Screen back refresh={() => Promise.all([refetch(), queue.refetch()])}>
      <T kind="small">Chapter {c.chapterNumber}{c.startPage ? `, pages ${c.startPage} to ${c.endPage}` : ""}</T>
      <T kind="title" style={{ marginBottom: 14 }}>{c.title}</T>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button kind="plain" icon="book-open-variant" label="Read" onPress={() => router.push({ pathname: "/read/[id]", params: { id } })} style={{ flex: 1 }} />
        <Button kind="plain" icon="headphones" label="Listen" onPress={() => router.push({ pathname: "/listen/[id]", params: { id } })} style={{ flex: 1 }} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <T kind="heading" style={s.section}>Games</T>
        {lang.status === "ready" ? <T kind="small">{done} of {playable.length} won</T> : null}
      </View>
      {speak.error ? <Notice>{messageOf(speak.error)}</Notice> : null}
      <Button kind="plain" icon="translate" label={`Language: ${language}`} busy={speak.isPending} onPress={() => setChoosing(true)} style={{ marginBottom: 16 }} />
      <LanguageSheet visible={choosing} onClose={() => setChoosing(false)}>
        <LanguageList original={lang.original} selected={lang.current} languages={lang.languages.map((l) => ({ ...l, note: l.code === lang.original ? "" : NOTES[l.status] }))}
          about="Every chapter of this book will use it. A new language takes a few minutes for each chapter, and the games you've won still count."
          onChoose={(code) => { setChoosing(false); if (code !== lang.current) speak.mutate(code); }} />
      </LanguageSheet>
      {lang.status === "working" ? (
        <View>
          <T kind="strong" style={{ marginBottom: 8 }}>Making the games in {language}</T>
          <Bar label={`Making the games in ${language}`} value={lang.progress} tint={color.gold} />
          <T kind="small" style={{ marginTop: 6 }}>{lang.progress}% done. You can leave and come back when they&apos;re ready.</T>
        </View>
      ) : lang.status === "failed" ? (
        <View>
          <Notice>{lang.error ?? "The games couldn't be made in this language."}</Notice>
          <Button label="Try again" busy={regenerate.isPending} onPress={() => regenerate.mutate()} />
        </View>
      ) : <>
      <Shelf games={c.games} order={queue.data?.order.map((o) => o.type)} next={next?.type} onOpen={(g) => (g.status === "ready" ? play(g.id) : regenerate.mutate())} />
      <View style={{ marginTop: 18 }}>
        {regenerate.error ? <Notice>{messageOf(regenerate.error)}</Notice> : null}
        {next ? <Button icon="play" label={`Play ${GAMES[next.type].name}`} onPress={() => play(next.id)} /> : null}
        {fresh ? (
          <View style={{ marginTop: 14 }}>
            <T kind="small">{fresh === 1 ? "A new game" : `${fresh} new games`} can be added to this chapter. Your progress stays, and it takes a minute or two.</T>
            <Button kind="plain" icon="plus" label={c.regenerating ? "Adding" : fresh === 1 ? "Add it" : "Add them"} busy={c.regenerating || regenerate.isPending} onPress={() => regenerate.mutate()} style={{ marginTop: 8 }} />
          </View>
        ) : missing ? (
          <View style={{ marginTop: 14 }}>
            <T kind="small">{missing === 1 ? "One game isn't" : `${missing} games aren't`} available {translated ? `in ${language} yet` : "because this chapter didn't offer enough material"}. You can finish the chapter without {missing === 1 ? "it" : "them"}.</T>
            <Button kind="quiet" label={c.regenerating ? "Trying again" : "Try making it again"} busy={c.regenerating || regenerate.isPending} onPress={() => regenerate.mutate()} />
          </View>
        ) : null}
      </View>
      </>}
      <T kind="heading" style={s.section}>Summary</T>
      <T>{c.summary}</T>
      <T kind="heading" style={s.section}>Key ideas</T>
      {c.keyConcepts.map((k) => (
        <Pressable key={k.name} accessibilityRole="button" accessibilityState={{ expanded: open === k.name }} onPress={() => setOpen(open === k.name ? null : k.name)} style={{ paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: color.line }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <T kind="strong" style={{ flex: 1 }}>{k.name[0].toUpperCase() + k.name.slice(1)}</T>
            <Icon name={open === k.name ? "chevron-up" : "chevron-down"} tint={color.soft} />
          </View>
          {open === k.name ? <T style={{ marginTop: 4 }}>{k.explanation}{k.page ? ` (page ${k.page})` : ""}</T> : null}
        </Pressable>
      ))}
      {c.completionPercentage ? <View style={{ marginTop: 24 }}><Bar label="Chapter progress" value={c.completionPercentage} /></View> : null}
    </Screen>
  );
}
