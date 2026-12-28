import { useMutation } from "@tanstack/react-query";
import { setAudioModeAsync, useAudioPlaylist, useAudioPlaylistStatus, type AudioSource } from "expo-audio";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FlatList, Platform, Pressable, View } from "react-native";
import { LanguageList, LanguageSheet } from "@/components/language-list";
import { Bar, Button, Icon, IconButton, Notice, Pending, Screen, T } from "@/components/ui";
import { formatTime, useActivity } from "@/lib/activity";
import { api } from "@/lib/api";
import { playable } from "@/lib/band";
import { t } from "@/lib/i18n";
import { queryClient, refreshProgress, useAudiobook, useAudioLanguages, useAudioScript } from "@/lib/queries";
import { color, themed } from "@/lib/theme";
import type { Audiobook } from "@/lib/types";
import { usePan } from "@/lib/use-pan";
import { useScrollToRow } from "@/lib/use-scroll-to-row";

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

export default function Listen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useAudioLanguages(id);
  const [chosen, setChosen] = useState<string>();
  const [choosing, setChoosing] = useState(false);
  useEffect(() => {
    // Links to audio expire, and the saved position moves, so reload everything on the next visit.
    return () => queryClient.removeQueries({ queryKey: ["audio", id] });
  }, [id]);
  if (!data) return <Screen back><Pending error={error} retry={refetch} /></Screen>;
  // What the reader picked for the whole book comes first. An older API only knows what was heard last.
  const language = chosen ?? data.preferred ?? data.last;
  const list = {
    original: data.original, languages: data.languages.map((l) => ({ ...l, note: STATUS[l.status] })), about: t("A new language takes a few minutes to record. After that it opens straight away."),
  };
  const choose = (code: string) => {
    setChosen(code);
    setChoosing(false);
    // The text and the games follow, so a book is never in two languages at once.
    api("POST", `/documents/${id.slice(0, id.lastIndexOf("-"))}/language`, { language: code }).then(() => {
      queryClient.removeQueries({ queryKey: ["text"] });
      refreshProgress();
    }).catch(() => {});
  };
  if (!language) return <Screen back title={data.title}><LanguageList {...list} onChoose={choose} /></Screen>;
  const change = () => {
    setChosen(language);
    setChoosing(true);
    refetch();
  };
  const name = data.languages.find((l) => l.code === language)?.nativeName ?? "";
  return (
    <>
      <Recording key={language} id={id} language={language} name={name} title={data.title} picker={<IconButton name="translate" label={t("Language: {language}", { language: name })} onPress={change} />} />
      <LanguageSheet visible={choosing} onClose={() => setChoosing(false)}>
        <LanguageList {...list} selected={language} onChoose={choose} />
      </LanguageSheet>
    </>
  );
}

const STATUS = { none: "", queued: "Recording", generating: "Recording", completed: "Ready", failed: "Didn't finish" } as const;
/** One chapter in one language: recording it if needed, then playing it. */
function Recording({ id, language, name, title, picker }: { id: string; language: string; name: string; title: string; picker: ReactNode }) {
  const { data, error, refetch } = useAudiobook(id, language);
  const [sources, setSources] = useState<AudioSource[]>();
  const retry = useMutation({ mutationFn: () => api<Audiobook>("POST", `/chapters/${id}/audiobook`, { language }), onSuccess: (d) => queryClient.setQueryData(["audio", id, language], d) });
  const segments = data?.generationStatus === "completed" ? data.segments : undefined;
  useEffect(() => {
    if (segments) loadSources(segments).then(setSources).catch(() => setSources([]));
  }, [segments]);
  if (!data) return <Screen back right={error ? picker : null} title={error ? title : undefined}><Pending error={error} retry={refetch} /></Screen>;
  if (data.generationStatus === "failed") {
    return (
      <Screen back title={data.title} right={picker}>
        <Notice>{data.error?.message ?? "The audio couldn't be made."}</Notice>
        <Button label="Try again" busy={retry.isPending} onPress={() => retry.mutate()} />
      </Screen>
    );
  }
  if (data.generationStatus !== "completed") {
    return (
      <Screen back title={data.title} right={picker}>
        <T kind="heading">{t("Recording this chapter in {language}", { language: name })}</T>
        <T style={{ color: color.soft, marginBottom: 18 }}>{t("It only happens once. You can leave and come back when it's ready.")}</T>
        <Bar label="Recording" value={data.progress} tint={color.gold} />
        <T kind="small" style={{ marginTop: 6 }}>{t("{n}% done", { n: data.progress })}</T>
      </Screen>
    );
  }
  if (!sources) return <Screen back><Pending error={null} retry={refetch} /></Screen>;
  if (!sources.length) return <Screen back title={data.title}><Notice>The audio couldn&apos;t be loaded. Go back and open it again.</Notice></Screen>;
  return <Player book={data} sources={sources} picker={picker} />;
}

const loadSources = (segments: Audiobook["segments"]) => Promise.all(segments.map(playable));

function Player({ book, sources, picker }: { book: Audiobook; sources: AudioSource[]; picker: ReactNode }) {
  const starts = useMemo(() => book.segments.map((_, i) => book.segments.slice(0, i).reduce((n, s) => n + s.duration, 0)), [book.segments]);
  const playlist = useAudioPlaylist({ sources, updateInterval: 500 });
  const status = useAudioPlaylistStatus(playlist);
  const [speed, setSpeed] = useState(1);
  const [drag, setDrag] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(book.position > 5 && book.position < book.duration - 5 ? book.position : null);
  const position = Math.min(book.duration, (starts[status.currentIndex] ?? 0) + status.currentTime);
  const shown = drag ?? target ?? position;
  useActivity(book.chapterId, "listen", status.playing);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: "doNotMix" }).catch(() => {});
    if (Platform.OS !== "web") playlist.setActiveForLockScreen(true, { title: book.title, artist: "ReadQuest" });
    return () => {
      if (Platform.OS !== "web") playlist.clearLockScreenControls();
    };
  }, [playlist, book.title]);

  // Seeking can cross into another segment, which has to load before its own seek works.
  useEffect(() => {
    if (target === null) return;
    const index = Math.max(0, starts.findLastIndex((s) => s <= target));
    if (status.currentIndex !== index) playlist.skipTo(index);
    else if (status.isLoaded) playlist.seekTo(target - starts[index]).finally(() => setTarget(null));
  }, [target, status.currentIndex, status.isLoaded, playlist, starts]);

  const latest = useRef(position);
  useEffect(() => {
    latest.current = target ?? position;
  });
  useEffect(() => {
    const save = () => api("PUT", `/audiobooks/${book.id}/position`, { position: latest.current }).catch(() => {});
    const timer = status.playing ? setInterval(save, 10_000) : undefined;
    return () => {
      clearInterval(timer);
      save();
    };
  }, [status.playing, book.id]);

  const seek = (to: number) => setTarget(Math.max(0, Math.min(book.duration - 0.5, to)));
  const toggle = () => {
    if (status.playing) return playlist.pause();
    if (position >= book.duration - 1) seek(0);
    playlist.play();
  };
  const faster = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    // eslint-disable-next-line react-hooks/immutability -- The player's speed is set this way.
    playlist.playbackRate = next;
    setSpeed(next);
  };
  return (
    <Screen back scroll={false} background={color.card} right={picker}>
      <T kind="small">{t("Chapter {n}", { n: book.chapterNumber })}</T>
      <T kind="title" numberOfLines={2} style={{ fontSize: 25, lineHeight: 32, marginBottom: 10 }}>{book.title}</T>
      <Script id={book.id} position={shown} playing={status.playing} onSeek={seek} />
      <View style={st.panel}>
        <Scrubber value={shown} max={book.duration} onDrag={setDrag} onSeek={(v) => { setDrag(null); seek(v); }} />
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T kind="small">{formatTime(shown)}</T><T kind="small">{formatTime(book.duration)}</T></View>
        <View style={st.controls}>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Speed, {n} times", { n: speed })} onPress={faster} style={st.speed}><T kind="strong" maxFontSizeMultiplier={1.1}>{speed}x</T></Pressable>
          <IconButton name="rewind-15" label="Back 15 seconds" onPress={() => seek(shown - 15)} />
          <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? t("Pause") : t("Play")} onPress={toggle} style={({ pressed }) => [st.play, pressed && { opacity: 0.8 }]}>
            <Icon name={status.playing ? "pause" : "play"} size={38} tint="#FFFFFF" />
          </Pressable>
          <IconButton name="fast-forward-15" label="Forward 15 seconds" onPress={() => seek(shown + 15)} />
          <IconButton name="book-open-variant" label="Read" onPress={() => router.replace({ pathname: "/read/[id]", params: { id: book.chapterId } })} />
        </View>
      </View>
    </Screen>
  );
}

/** The chapter's words, with the paragraph being spoken marked. Tapping another one plays from there. */
function Script({ id, position, playing, onSeek }: { id: string; position: number; playing: boolean; onSeek: (to: number) => void }) {
  const { data } = useAudioScript(id);
  const now = data ? (data.starts.findLast((s) => s.at <= position + 0.3)?.paragraph ?? 0) : 0;
  const { list, go, onScrollToIndexFailed } = useScrollToRow(0);
  // Someone who scrolls ahead to look at something isn't pulled back until the next paragraph.
  useEffect(() => {
    if (data) go(now, playing);
  }, [now, data, playing, go]);
  // The words are an extra. If they can't be loaded, the audio still plays.
  if (!data) return <View style={{ flex: 1 }} />;
  const startOf = (paragraph: number) => data.starts.find((s) => s.paragraph === paragraph)?.at;
  return (
    <FlatList ref={list} style={{ flex: 1, marginHorizontal: -10 }} data={data.paragraphs} extraData={now} keyExtractor={(_, i) => String(i)} showsVerticalScrollIndicator={false} onScrollToIndexFailed={onScrollToIndexFailed} contentContainerStyle={{ paddingBottom: 24 }}
      renderItem={({ item, index }: { item: string; index: number }) => {
        const at = startOf(index);
        return (
          <Pressable accessibilityRole="button" accessibilityState={{ selected: index === now }} accessibilityHint={t("Plays from here")} disabled={at === undefined} onPress={() => onSeek(at!)} style={[st.paragraph, index === now && { backgroundColor: color.goldPale }]}>
            <T style={{ fontSize: 18, lineHeight: 29, color: index === now ? color.ink : color.soft }}>{item}</T>
          </Pressable>
        );
      }} />
  );
}

function Scrubber({ value, max, onDrag, onSeek }: { value: number; max: number; onDrag: (v: number) => void; onSeek: (v: number) => void }) {
  const [width, setWidth] = useState(1);
  const start = useRef(0);
  const timeAt = (px: number) => Math.max(0, Math.min(1, px / width)) * max;
  const pan = usePan({
    enabled: true,
    onStart: (x) => { start.current = x; onDrag(timeAt(x)); },
    onMove: (dx) => onDrag(timeAt(start.current + dx)),
    onEnd: (dx) => onSeek(timeAt(start.current + dx)),
    onCancel: () => onSeek(value),
  });
  const at = `${(value / max) * 100}%` as const;
  return (
    <View {...pan} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessible accessibilityRole="adjustable" accessibilityLabel={t("Playback position")} accessibilityValue={{ text: `${formatTime(value)} / ${formatTime(max)}` }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]} onAccessibilityAction={(e) => onSeek(value + (e.nativeEvent.actionName === "increment" ? 15 : -15))} style={{ height: 44, justifyContent: "center" }}>
      <View pointerEvents="none" style={{ height: 8, borderRadius: 4, backgroundColor: color.line }}><View style={{ width: at, height: 8, borderRadius: 4, backgroundColor: color.ribbon }} /></View>
      <View pointerEvents="none" style={[st.thumb, { left: at }]} />
    </View>
  );
}
const st = themed(() => ({
  panel: { borderTopWidth: 1, borderTopColor: color.line, paddingTop: 4, paddingBottom: 8 },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  play: { width: 72, height: 72, borderRadius: 36, backgroundColor: color.ribbon, alignItems: "center", justifyContent: "center" },
  speed: { width: 52, minHeight: 44, borderRadius: 10, borderWidth: 2, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  paragraph: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, marginBottom: 6 },
  thumb: { position: "absolute", width: 22, height: 22, borderRadius: 11, marginLeft: -11, backgroundColor: color.ribbon, borderWidth: 3, borderColor: "#FFFFFF" },
}));
