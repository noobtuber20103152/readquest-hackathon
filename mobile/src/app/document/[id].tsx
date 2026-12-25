import { useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, Platform, Pressable, StyleSheet, View } from "react-native";
import { Cover, STAGE } from "@/components/book-row";
import { Bar, Button, Icon, IconButton, Notice, Pending, s, Screen, T } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { isWorking, queryClient, refreshProgress, useBook } from "@/lib/queries";
import { color } from "@/lib/theme";
import type { ProcessingStatus } from "@/lib/types";

const STAGES: ProcessingStatus[] = ["extracting", "detecting_chapters", "generating_content", "generating_embeddings"];

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;

export default function Book() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useBook(id);
  const retry = useMutation({ mutationFn: () => api("POST", "/documents/process", { documentId: id }), onSuccess: () => refetch() });
  const remove = useMutation({
    mutationFn: () => api("DELETE", `/documents/${id}`),
    onSuccess() {
      queryClient.removeQueries({ queryKey: ["book", id] });
      refreshProgress();
      router.replace("/library");
    },
  });
  if (!data) return <Screen back><Pending error={error} retry={refetch} /></Screen>;
  const { document: doc, chapters } = data;
  const confirmRemove = () => {
    const message = `“${doc.title}”, its games, audio and progress will be deleted. This can't be undone. You keep your XP.`;
    if (Platform.OS === "web") {
      if (window.confirm(message)) remove.mutate();
    } else Alert.alert("Delete this book?", message, [{ text: "Keep it", style: "cancel" }, { text: "Delete book", style: "destructive", onPress: () => remove.mutate() }]);
  };
  const stage = STAGES.indexOf(doc.processingStatus);
  return (
    <Screen back refresh={refetch} right={<IconButton name="trash-can-outline" label="Delete this book" disabled={remove.isPending} onPress={confirmRemove} />}>
      <View style={{ flexDirection: "row", gap: 18, alignItems: "center", marginBottom: 20 }}>
        <Cover doc={doc} size={84} />
        <View style={{ flex: 1 }}>
          <T kind="title" style={{ fontSize: 26, lineHeight: 32 }}>{doc.title}</T>
          <T kind="small">{[doc.totalPages && count(doc.totalPages, "page"), doc.totalChapters && count(doc.totalChapters, "chapter")].filter(Boolean).join(", ") || doc.originalFileName}</T>
        </View>
      </View>
      {remove.error || retry.error ? <Notice>{messageOf(remove.error ?? retry.error)}</Notice> : null}
      {doc.processingStatus === "failed" ? (
        <>
          <Notice>{doc.processingError?.message ?? "This book couldn't be processed."}</Notice>
          {doc.processingError?.retryable !== false ? <Button label="Try again" busy={retry.isPending} onPress={() => retry.mutate()} /> : <Button label="Delete and choose another file" kind="plain" onPress={confirmRemove} />}
        </>
      ) : isWorking(doc) ? (
        <View style={st.card}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
            <T kind="heading">Getting your book ready</T>
            <T kind="heading" style={{ color: color.soft }}>{doc.processingProgress}%</T>
          </View>
          <T style={{ color: color.soft, marginBottom: 14 }}>{doc.processingStatus === "queued" ? "Waiting for its turn. Two books are made at a time, and this one starts by itself." : "This takes a few minutes for a long book. You can leave this screen and come back."}</T>
          <Bar label="Processing" value={doc.processingProgress} tint={color.gold} />
          <View style={{ marginTop: 16, gap: 10 }}>
            {STAGES.map((k, i) => (
              <View key={k} style={{ gap: 8 }}>
                <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                  <Icon name={i < stage ? "check-circle" : i === stage ? "progress-clock" : "circle-outline"} tint={i < stage ? color.leaf : i === stage ? color.ribbon : color.soft} />
                  <T kind={i === stage ? "strong" : "body"}>{k === "extracting" && doc.scanned ? "Reading the scanned pages" : STAGE[k]}{k === "generating_content" && i === stage && doc.totalChapters ? `, ${doc.readyChapters} of ${count(doc.totalChapters, "chapter")} ready` : ""}</T>
                </View>
                {k === "generating_content" && i === stage ? doc.chaptersInProgress?.map((c) => (
                  <View key={c.chapterNumber} style={{ marginLeft: 32, gap: 4 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T kind="small">Chapter {c.chapterNumber}</T><T kind="small">{c.percent}%</T></View>
                    <Bar height={6} label={`Chapter ${c.chapterNumber} games`} value={c.percent} tint={color.gold} />
                  </View>
                )) : null}
              </View>
            ))}
          </View>
        </View>
      ) : (
        <>
          <Bar label="Book progress" value={doc.completionPercentage} />
          <T kind="small" style={{ marginTop: 4 }}>{doc.completedChapters} of {count(doc.totalChapters, "chapter")} done</T>
          <T kind="heading" style={s.section}>Chapters</T>
          {chapters.map((c) => {
            const locked = c.status === "locked";
            const line = locked ? "Finish the chapter before this one to unlock it" : c.status === "completed" ? "Completed" : `${c.completedGames.length} of ${c.totalGames} games done, ${c.estimatedReadingTime} min read`;
            return (
              <Pressable key={c.id} disabled={locked} accessibilityRole="button" accessibilityState={{ disabled: locked }} accessibilityLabel={`Chapter ${c.chapterNumber}, ${c.title}. ${line}`}
                onPress={() => router.push({ pathname: "/chapter/[id]", params: { id: c.id } })} style={({ pressed }) => [st.chapter, pressed && { opacity: 0.6 }]}>
                <T kind="heading" style={{ width: 34, color: locked ? color.soft : color.ribbon }}>{c.chapterNumber}</T>
                <View style={{ flex: 1 }}><T kind="strong" style={locked && { color: color.soft }}>{c.title}</T><T kind="small">{line}</T></View>
                <Icon name={locked ? "lock" : c.status === "completed" ? "check-circle" : "chevron-right"} tint={c.status === "completed" ? color.leaf : color.soft} />
              </Pressable>
            );
          })}
        </>
      )}
    </Screen>
  );
}
const st = StyleSheet.create({
  card: { backgroundColor: color.card, borderRadius: 14, padding: 20 },
  chapter: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 64, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: color.line },
});
