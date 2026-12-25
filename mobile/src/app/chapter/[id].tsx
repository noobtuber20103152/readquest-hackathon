import { useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Shelf } from "@/components/shelf";
import { Bar, Button, Empty, Icon, Notice, Pending, s, Screen, T } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { queryClient, useChapter, useQueue } from "@/lib/queries";
import { color, GAMES } from "@/lib/theme";
import type { ChapterDetail } from "@/lib/types";

export default function Chapter() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: c, error, refetch } = useChapter(id);
  const queue = useQueue(id, !!c && c.status !== "locked");
  const [open, setOpen] = useState<string | null>(null);
  const regenerate = useMutation({ mutationFn: () => api<ChapterDetail>("POST", `/chapters/${id}/games/generate`), onSuccess: (d) => queryClient.setQueryData(["chapter", id], d) });
  if (!c) return <Screen back><Pending error={error} retry={refetch} /></Screen>;
  if (c.status === "locked") return <Screen back title={c.title}><Empty icon="lock" title="This chapter is locked">Win every game in the chapter before it to open this one.</Empty></Screen>;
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
        <T kind="small">{done} of {playable.length} won</T>
      </View>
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
            <T kind="small">{missing === 1 ? "One game isn't" : `${missing} games aren't`} available because this chapter didn&apos;t offer enough material. You can finish the chapter without {missing === 1 ? "it" : "them"}.</T>
            <Button kind="quiet" label={c.regenerating ? "Trying again" : "Try making it again"} busy={c.regenerating || regenerate.isPending} onPress={() => regenerate.mutate()} />
          </View>
        ) : null}
      </View>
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
