import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation } from "@tanstack/react-query";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, View } from "react-native";
import { LanguageList, LanguageSheet } from "@/components/language-list";
import { Bar, Button, IconButton, Notice, Pending, Screen, T } from "@/components/ui";
import { useActivity } from "@/lib/activity";
import { api, messageOf } from "@/lib/api";
import { queryClient, useChapterText } from "@/lib/queries";
import { color, font } from "@/lib/theme";
import type { ChapterText } from "@/lib/types";

const SIZES = [16, 18, 20, 23, 27];
const KEY = "reader-size";
const NOTES = { none: "", ready: "Ready", working: "Translating", failed: "Didn't finish" } as const;

export default function Read() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useChapterText(id);
  const [size, setSize] = useState(1);
  const [choosing, setChoosing] = useState(false);
  const speak = useMutation({
    mutationFn: async (language: string) => {
      // A reload that is already on its way would bring the old language back.
      await queryClient.cancelQueries({ queryKey: ["text", id] });
      return api<ChapterText>("POST", `/chapters/${id}/text/language`, { language });
    },
    onSuccess: (d) => {
      queryClient.setQueryData(["text", id], d);
      // The choice is for the whole book, so its other chapters load again.
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] === "text" && q.queryKey[1] !== id });
    },
  });
  const nameOf = (code?: string) => data?.languages.find((l) => l.code === code)?.name ?? "";
  useActivity(id, "read", useIsFocused() && !!data?.paragraphs.length);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => v && setSize(Number(v))).catch(() => {});
  }, []);
  const change = (by: number) => {
    const n = Math.max(0, Math.min(SIZES.length - 1, size + by));
    setSize(n);
    AsyncStorage.setItem(KEY, String(n)).catch(() => {});
  };
  const px = SIZES[size] ?? 18;
  return (
    <Screen back scroll={false} background={color.card} right={
      <View style={{ flexDirection: "row" }}>
        <IconButton name="translate" label={data ? `Language: ${nameOf(data.language)}` : "Language"} disabled={!data || speak.isPending} onPress={() => setChoosing(true)} />
        <IconButton name="format-font-size-decrease" label="Smaller text" disabled={size === 0} onPress={() => change(-1)} />
        <IconButton name="format-font-size-increase" label="Larger text" disabled={size === SIZES.length - 1} onPress={() => change(1)} />
      </View>}>
      {!data || speak.isPending ? <Pending error={data ? null : error} retry={refetch} /> : (
        <FlatList key={data.language} data={data.paragraphs} keyExtractor={(_, i) => String(i)} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}
          renderItem={({ item }) => <T selectable style={{ fontFamily: data.language === "en" ? font.reading : font.body, fontSize: px, lineHeight: px * 1.65, marginBottom: px * 0.9 }}>{item}</T>}
          ListHeaderComponent={
            <>
              {speak.error ? <Notice>{messageOf(speak.error)}</Notice> : null}
              {data.language !== data.original ? <T kind="small" style={{ marginBottom: 14 }}>Translated from {nameOf(data.original)} by Sarvam AI. Names and terms may differ a little from the book.</T> : null}
            </>}
          ListFooterComponent={data.status === "working" ? (
            <View>
              <T kind="strong" style={{ marginBottom: 8 }}>{data.paragraphs.length ? "Translating the rest" : `Translating into ${nameOf(data.language)}`}</T>
              <Bar label="Translating" value={data.progress} tint={color.gold} />
              <T kind="small" style={{ marginTop: 6 }}>{data.progress}% done{data.paragraphs.length ? ". You can start reading." : ""}</T>
            </View>
          ) : data.status === "failed" ? (
            <View>
              <Notice>{data.error ?? "The chapter couldn't be translated."}</Notice>
              <Button label="Try again" onPress={() => speak.mutate(data.language)} />
            </View>
          ) : <Button icon="play" label="Play this chapter's games" onPress={() => router.dismissTo({ pathname: "/chapter/[id]", params: { id } })} style={{ marginTop: 12 }} />} />
      )}
      {data ? (
        <LanguageSheet visible={choosing} onClose={() => setChoosing(false)}>
          <LanguageList original={data.original} selected={data.language} languages={data.languages.map((l) => ({ ...l, note: l.code === data.original ? "" : NOTES[l.status] }))}
            about="Every chapter of this book will open in it. You can start reading while the rest is translated."
            onChoose={(code) => { setChoosing(false); if (code !== data.language) speak.mutate(code); }} />
        </LanguageSheet>
      ) : null}
    </Screen>
  );
}
