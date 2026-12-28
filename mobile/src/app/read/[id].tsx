import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery } from "@tanstack/react-query";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FlatList, View } from "react-native";
import { LanguageList, LanguageSheet } from "@/components/language-list";
import { Bar, Button, IconButton, Notice, Pending, Screen, T } from "@/components/ui";
import { useActivity } from "@/lib/activity";
import { api, messageOf } from "@/lib/api";
import { t } from "@/lib/i18n";
import { setPrefs } from "@/lib/prefs";
import { queryClient, refreshProgress, useChapterText } from "@/lib/queries";
import { color, font, isDark } from "@/lib/theme";
import type { ChapterText } from "@/lib/types";
import { useScrollToRow } from "@/lib/use-scroll-to-row";

const SIZES = [16, 18, 20, 23, 27];
const KEY = "reader-size";
const NOTES = { none: "", ready: "Ready", working: "Translating", failed: "Didn't finish" } as const;

export default function Read() {
  /** `passage`, or `prompt` and `answer`, name the part of the chapter to open at. */
  const { id, passage, prompt, answer } = useLocalSearchParams<{ id: string; passage?: string; prompt?: string; answer?: string }>();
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
      // The choice is for the whole book, so its other chapters, its audio and its games load again.
      queryClient.removeQueries({ predicate: (q) => ["text", "audio"].includes(String(q.queryKey[0])) && q.queryKey[1] !== id });
      refreshProgress();
    },
  });
  const wanted = !!(passage || prompt || answer);
  const place = useQuery({
    queryKey: ["place", id, data?.language, passage, prompt, answer], enabled: wanted && data?.status === "ready", staleTime: Infinity,
    queryFn: () => api<{ paragraph: number | null }>("POST", `/chapters/${id}/text/find`, { passage, prompt, answer }),
  });
  const nameOf = (code?: string) => data?.languages.find((l) => l.code === code)?.nativeName ?? "";
  useActivity(id, "read", useIsFocused() && !!data?.paragraphs.length);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => v && setSize(Number(v))).catch(() => {});
  }, []);
  const change = (by: number) => {
    const n = Math.max(0, Math.min(SIZES.length - 1, size + by));
    setSize(n);
    AsyncStorage.setItem(KEY, String(n)).catch(() => {});
  };
  const looking = wanted && place.isLoading;
  return (
    <Screen back scroll={false} background={color.card} right={
      <View style={{ flexDirection: "row" }}>
        <IconButton name="headphones" label="Listen" disabled={!data} onPress={() => router.push({ pathname: "/listen/[id]", params: { id } })} />
        <IconButton name="translate" label={data ? t("Language: {language}", { language: nameOf(data.language) }) : "Language"} disabled={!data || speak.isPending} onPress={() => setChoosing(true)} />
        <IconButton name={isDark() ? "white-balance-sunny" : "weather-night"} label={isDark() ? "Light page" : "Dark page"} onPress={() => setPrefs({ theme: isDark() ? "light" : "dark" })} />
        <IconButton name="format-font-size-decrease" label="Smaller text" disabled={size === 0} onPress={() => change(-1)} />
        <IconButton name="format-font-size-increase" label="Larger text" disabled={size === SIZES.length - 1} onPress={() => change(1)} />
      </View>}>
      {!data || speak.isPending || looking ? <Pending error={data ? null : error} retry={refetch} /> : (
        <Page key={data.language} id={id} data={data} px={SIZES[size] ?? 18} found={place.data?.paragraph ?? null}
          header={
            <>
              {speak.error ? <Notice>{messageOf(speak.error)}</Notice> : null}
              {place.data && place.data.paragraph === null ? <Notice>This part couldn&apos;t be found in the chapter, so here it is from where you stopped.</Notice> : null}
              {data.language !== data.original ? <T kind="small" style={{ marginBottom: 14 }}>{t("Translated from {language} by Sarvam AI. Names and terms may differ a little from the book.", { language: nameOf(data.original) })}</T> : null}
            </>}
          footer={data.status === "working" ? (
            <View>
              <T kind="strong" style={{ marginBottom: 8 }}>{data.paragraphs.length ? t("Translating the rest") : t("Translating into {language}", { language: nameOf(data.language) })}</T>
              <Bar label="Translating" value={data.progress} tint={color.gold} />
              <T kind="small" style={{ marginTop: 6 }}>{data.paragraphs.length ? t("{n}% done. You can start reading.", { n: data.progress }) : t("{n}% done", { n: data.progress })}</T>
            </View>
          ) : data.status === "failed" ? (
            <View>
              <Notice>{data.error ?? "The chapter couldn't be translated."}</Notice>
              <Button label="Try again" onPress={() => speak.mutate(data.language)} />
            </View>
          ) : <Button icon="play" label="Now play its games" onPress={() => router.dismissTo({ pathname: "/chapter/[id]", params: { id } })} style={{ marginTop: 12 }} />} />
      )}
      {data ? (
        <LanguageSheet visible={choosing} onClose={() => setChoosing(false)}>
          <LanguageList original={data.original} selected={data.language} languages={data.languages.map((l) => ({ ...l, note: l.code === data.original ? "" : NOTES[l.status] }))}
            about="This book's text, audio and games will use it. You can start reading while the rest is translated."
            onChoose={(code) => { setChoosing(false); if (code !== data.language) speak.mutate(code); }} />
        </LanguageSheet>
      ) : null}
    </Screen>
  );
}

/** The text. It opens at the passage asked for, or where the reader stopped, and keeps their place as they go. */
function Page({ id, data, px, found, header, footer }: { id: string; data: ChapterText; px: number; found: number | null; header: ReactNode; footer: ReactNode }) {
  // A chapter read to the end opens at its beginning again.
  const [start] = useState(() => found ?? ((data.paragraph ?? 0) >= data.paragraphs.length - 1 ? 0 : data.paragraph ?? 0));
  const { list, onScrollToIndexFailed } = useScrollToRow(start);
  const place = useRef(start);
  const total = useRef(data.paragraphs.length);
  useEffect(() => {
    total.current = data.paragraphs.length;
  });
  const saved = useRef(data.paragraph ?? 0);
  const save = useCallback(() => {
    if (place.current === saved.current || !total.current) return;
    saved.current = place.current;
    queryClient.setQueryData<ChapterText>(["text", id], (old) => old && { ...old, paragraph: place.current });
    api("PUT", `/chapters/${id}/text/position`, { paragraph: place.current, of: total.current }).then(() => {
      queryClient.invalidateQueries({ queryKey: ["chapter", id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    }).catch(() => {});
  }, [id]);
  useEffect(() => {
    // Opening the chapter counts as starting it, even before any scrolling.
    if (saved.current === 0 && place.current === 0) saved.current = -1;
    const timer = setInterval(save, 4000);
    return () => {
      clearInterval(timer);
      save();
    };
  }, [save]);
  // The list needs the same objects every time.
  const viewed = useMemo(() => [{
    viewabilityConfig: { itemVisiblePercentThreshold: 20, minimumViewTime: 300 },
    onViewableItemsChanged({ viewableItems }: { viewableItems: { index?: number | null }[] }) {
      const rows = viewableItems.map((v) => v.index).filter((i): i is number => i !== null);
      if (!rows.length) return;
      const last = Math.max(...rows);
      // At the end of the chapter the last paragraph counts, not the one at the top of the screen.
      place.current = last >= total.current - 1 ? total.current : Math.min(...rows);
    },
  }], []);
  return (
    <FlatList ref={list} data={data.paragraphs} keyExtractor={(_, i) => String(i)} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}
      viewabilityConfigCallbackPairs={viewed} onScrollToIndexFailed={onScrollToIndexFailed} initialNumToRender={Math.min(40, start + 12)} ListHeaderComponent={<>{header}</>} ListFooterComponent={<>{footer}</>}
      renderItem={({ item, index }: { item: string; index: number }) => (
        <T selectable style={[{ fontFamily: data.language === "en" ? font.reading : font.body, fontSize: px, lineHeight: px * 1.65, marginBottom: px * 0.9 }, index === found && { backgroundColor: color.goldPale, borderRadius: 8, padding: 10, marginHorizontal: -10 }]}>{item}</T>
      )} />
  );
}
