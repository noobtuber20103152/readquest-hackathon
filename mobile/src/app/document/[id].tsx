import { useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Platform, Pressable, View } from "react-native";
import { Cover, STAGE } from "@/components/book-row";
import { Bar, Button, Icon, IconButton, Notice, Pending, s, Screen, T } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { t, tn } from "@/lib/i18n";
import { askPermission, canNotify, hasPermission } from "@/lib/notifications";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { isWorking, queryClient, refreshProgress, useBook } from "@/lib/queries";
import { color, themed } from "@/lib/theme";
import type { ChapterItem, ProcessingStatus } from "@/lib/types";

const STAGES: ProcessingStatus[] = ["extracting", "detecting_chapters", "generating_content", "generating_embeddings"];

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
    const message = t("“{title}”, its games, audio and progress will be deleted. This can't be undone. You keep your XP.", { title: doc.title });
    if (Platform.OS === "web") {
      if (window.confirm(message)) remove.mutate();
    } else Alert.alert(t("Delete this book?"), message, [{ text: t("Keep it"), style: "cancel" }, { text: t("Delete book"), style: "destructive", onPress: () => remove.mutate() }]);
  };
  const stage = STAGES.indexOf(doc.processingStatus);
  // The first chapters can be read and played while the rest are made.
  const open = isWorking(doc) && chapters.some((c) => c.status !== "locked");
  const list = chapters.map((c) => <ChapterRow key={c.id} chapter={c} making={isWorking(doc) && c.processingStatus !== "completed"} />);
  return (
    <Screen back refresh={refetch} right={<IconButton name="trash-can-outline" label="Delete this book" disabled={remove.isPending} onPress={confirmRemove} />}>
      <View style={{ flexDirection: "row", gap: 18, alignItems: "center", marginBottom: 20 }}>
        <Cover doc={doc} size={84} />
        <View style={{ flex: 1 }}>
          <T kind="title" style={{ fontSize: 26, lineHeight: 32 }}>{doc.title}</T>
          <T kind="small">{[doc.totalPages && tn(doc.totalPages, "1 page", "{n} pages"), doc.totalChapters && tn(doc.totalChapters, "1 chapter", "{n} chapters")].filter(Boolean).join(", ") || doc.originalFileName}</T>
        </View>
      </View>
      {remove.error || retry.error ? <Notice>{messageOf(remove.error ?? retry.error)}</Notice> : null}
      {doc.processingStatus === "failed" ? (
        <>
          <Notice>{doc.processingError?.message ?? "This book couldn't be processed."}</Notice>
          {doc.processingError?.retryable !== false ? <Button label="Try again" busy={retry.isPending} onPress={() => retry.mutate()} /> : <Button label="Delete and choose another file" kind="plain" onPress={confirmRemove} />}
        </>
      ) : isWorking(doc) ? (
        <>
        {open ? <View style={{ marginBottom: 24 }}>{list}</View> : null}
        <View style={st.card}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
            <T kind="heading">{t("Getting your book ready")}</T>
            <T kind="heading" style={{ color: color.soft }}>{doc.processingProgress}%</T>
          </View>
          <T style={{ color: color.soft, marginBottom: 14 }}>{doc.processingStatus === "queued" ? t("Waiting for its turn. Two books are made at a time, and this one starts by itself.") : open ? t("You can start now. The other chapters open as you finish the ones before them.") : t("The first chapter opens as soon as its games are ready. You can leave this screen and come back.")}</T>
          <Bar label="Processing" value={doc.processingProgress} tint={color.gold} />
          <View style={{ marginTop: 16, gap: 10 }}>
            {STAGES.map((k, i) => (
              <View key={k} style={{ gap: 8 }}>
                <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                  <Icon name={i < stage ? "check-circle" : i === stage ? "progress-clock" : "circle-outline"} tint={i < stage ? color.leaf : i === stage ? color.ribbon : color.soft} />
                  <T kind={i === stage ? "strong" : "body"}>{t(k === "extracting" && doc.scanned ? "Reading the scanned pages" : STAGE[k])}{k === "generating_content" && i === stage && doc.totalChapters ? `, ${t("{n} of {of} chapters ready", { n: doc.readyChapters, of: doc.totalChapters })}` : ""}</T>
                </View>
                {k === "generating_content" && i === stage ? doc.chaptersInProgress?.map((c) => (
                  <View key={c.chapterNumber} style={{ marginLeft: 32, gap: 4 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T kind="small">{t("Chapter {n}", { n: c.chapterNumber })}</T><T kind="small">{c.percent}%</T></View>
                    <Bar height={6} label={t("Chapter {n} games", { n: c.chapterNumber })} value={c.percent} tint={color.gold} />
                  </View>
                )) : null}
              </View>
            ))}
          </View>
          <TellMe />
        </View>
        </>
      ) : (
        <>
          <Bar label="Book progress" value={doc.completionPercentage} />
          <T kind="small" style={{ marginTop: 4 }}>{t("Chapters done: {n} of {of}", { n: doc.completedChapters, of: doc.totalChapters })}</T>
          <T kind="heading" style={s.section}>{t("Chapters")}</T>
          {list}
        </>
      )}
    </Screen>
  );
}
function ChapterRow({ chapter: c, making }: { chapter: ChapterItem; making: boolean }) {
  const locked = c.status === "locked";
  const line = making ? t("Its games are being made") : locked ? t("Finish the chapter before this one to open it") : c.status === "completed" ? t("Completed")
    : `${t("{n} of {of} wins", { n: Math.min(c.completedGames.length, c.gamesNeeded), of: c.gamesNeeded })}, ${t("{n} min read", { n: c.estimatedReadingTime })}`;
  return (
    <Pressable disabled={locked} accessibilityRole="button" accessibilityState={{ disabled: locked }} accessibilityLabel={`${t("Chapter {n}", { n: c.chapterNumber })}, ${c.title}. ${line}`}
      onPress={() => router.push({ pathname: "/chapter/[id]", params: { id: c.id } })} style={({ pressed }) => [st.chapter, pressed && { opacity: 0.6 }]}>
      <T kind="heading" style={{ width: 34, color: locked ? color.soft : color.ribbon }}>{c.chapterNumber}</T>
      <View style={{ flex: 1 }}><T kind="strong" style={locked && { color: color.soft }}>{c.title}</T><T kind="small">{line}</T></View>
      <Icon name={making ? "progress-clock" : locked ? "lock" : c.status === "completed" ? "check-circle" : "chevron-right"} tint={c.status === "completed" ? color.leaf : color.soft} />
    </Pressable>
  );
}
/** Asks to send notifications at the moment they are useful, not when the app first opens. */
function TellMe() {
  const [state, setState] = useState<"hidden" | "ask" | "on">("hidden");
  const { bookReady } = usePrefs();
  useEffect(() => {
    if (canNotify) hasPermission().then((yes) => setState(yes ? "on" : "ask"));
  }, []);
  if (state === "hidden") return null;
  if (state === "on" && bookReady) return <T kind="small" style={{ marginTop: 16 }}>{t("You'll get a notification when it's ready.")}</T>;
  const ask = async () => {
    setPrefs({ bookReady: true });
    setState((await askPermission()) ? "on" : "hidden");
  };
  return <Button kind="plain" icon="bell-outline" label="Tell me when it's ready" onPress={ask} style={{ marginTop: 16 }} />;
}
const st = themed(() => ({
  card: { backgroundColor: color.card, borderRadius: 14, padding: 20 },
  chapter: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 64, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: color.line },
}));
