import { useMutation } from "@tanstack/react-query";
import { setAudioModeAsync, useAudioPlaylist, useAudioPlaylistStatus, type AudioSource } from "expo-audio";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { clothFor } from "@/components/book-row";
import { Bar, Button, Icon, IconButton, Notice, Pending, Screen, T } from "@/components/ui";
import { formatTime, useActivity } from "@/lib/activity";
import { api } from "@/lib/api";
import { playable } from "@/lib/band";
import { queryClient, useAudiobook, useAudioLanguages } from "@/lib/queries";
import { color } from "@/lib/theme";
import type { Audiobook, AudioLanguages } from "@/lib/types";
import { usePan } from "@/lib/use-pan";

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
  const language = chosen ?? data.last;
  if (!language) return <Screen back title={data.title}><LanguageList data={data} onChoose={setChosen} /></Screen>;
  const change = () => {
    setChosen(language);
    setChoosing(true);
    refetch();
  };
  const name = data.languages.find((l) => l.code === language)?.name ?? "this language";
  return (
    <>
      <Recording key={language} id={id} language={language} name={name} title={data.title} picker={<Button kind="plain" icon="translate" label={`Language: ${name}`} onPress={change} style={{ marginTop: 24 }} />} />
      <Modal visible={choosing} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setChoosing(false)}>
        <Screen edges={["top", "bottom"]} right={<IconButton name="close" label="Close" onPress={() => setChoosing(false)} />}>
          <LanguageList data={data} selected={language} onChoose={(code) => { setChosen(code); setChoosing(false); }} />
        </Screen>
      </Modal>
    </>
  );
}

const STATUS = { none: "", queued: "Recording", generating: "Recording", completed: "Ready", failed: "Didn't finish" } as const;
function LanguageList({ data, selected, onChoose }: { data: AudioLanguages; selected?: string; onChoose: (code: string) => void }) {
  return (
    <View accessibilityRole="radiogroup">
      <T kind="heading">Choose a language</T>
      <T style={{ color: color.soft, marginBottom: 12 }}>A new language takes a few minutes to record. After that it opens straight away.</T>
      {data.languages.map((l) => {
        const note = [l.code === data.original ? "Book's language" : "", STATUS[l.status]].filter(Boolean).join(", ");
        const on = l.code === selected;
        return (
          <Pressable key={l.code} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={[l.name, note].filter(Boolean).join(", ")} onPress={() => onChoose(l.code)}
            style={({ pressed }) => [st.language, on && { borderColor: color.ink }, pressed && { opacity: 0.7 }]}>
            <View style={{ flex: 1 }}>
              {/* The system font has every script; the app's own fonts don't. */}
              <Text style={st.native}>{l.nativeName}</Text>
              {l.nativeName !== l.name ? <T kind="small">{l.name}</T> : null}
            </View>
            {note ? <T kind="small">{note}</T> : null}
            {on ? <Icon name="check" /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** One chapter in one language: recording it if needed, then playing it. */
function Recording({ id, language, name, title, picker }: { id: string; language: string; name: string; title: string; picker: ReactNode }) {
  const { data, error, refetch } = useAudiobook(id, language);
  const [sources, setSources] = useState<AudioSource[]>();
  const retry = useMutation({ mutationFn: () => api<Audiobook>("POST", `/chapters/${id}/audiobook`, { language }), onSuccess: (d) => queryClient.setQueryData(["audio", id, language], d) });
  const segments = data?.generationStatus === "completed" ? data.segments : undefined;
  useEffect(() => {
    if (segments) loadSources(segments).then(setSources).catch(() => setSources([]));
  }, [segments]);
  if (!data) return <Screen back title={error ? title : undefined}><Pending error={error} retry={refetch} />{error ? picker : null}</Screen>;
  if (data.generationStatus === "failed") {
    return (
      <Screen back title={data.title}>
        <Notice>{data.error?.message ?? "The audio couldn't be made."}</Notice>
        <Button label="Try again" busy={retry.isPending} onPress={() => retry.mutate()} />
        {picker}
      </Screen>
    );
  }
  if (data.generationStatus !== "completed") {
    return (
      <Screen back title={data.title}>
        <T kind="heading">Recording this chapter in {name}</T>
        <T style={{ color: color.soft, marginBottom: 18 }}>It only happens once. You can leave and come back when it&apos;s ready.</T>
        <Bar label="Recording" value={data.progress} tint={color.gold} />
        <T kind="small" style={{ marginTop: 6 }}>{data.progress}% done</T>
        {picker}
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
  const cloth = clothFor(book.documentId);
  return (
    <Screen back>
      <View style={[st.cover, { backgroundColor: cloth.cloth }]}>
        <Icon name="headphones" size={64} tint={cloth.text} />
        <T kind="heading" style={{ color: cloth.text, textAlign: "center" }}>Chapter {book.chapterNumber}</T>
      </View>
      <T kind="title" style={{ textAlign: "center", marginBottom: 20 }}>{book.title}</T>
      <Scrubber value={shown} max={book.duration} onDrag={setDrag} onSeek={(v) => { setDrag(null); seek(v); }} />
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T kind="small">{formatTime(shown)}</T><T kind="small">{formatTime(book.duration)}</T></View>
      <View style={st.controls}>
        <IconButton name="rewind-15" label="Back 15 seconds" onPress={() => seek(shown - 15)} />
        <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? "Pause" : "Play"} onPress={toggle} style={({ pressed }) => [st.play, pressed && { opacity: 0.8 }]}>
          <Icon name={status.playing ? "pause" : "play"} size={42} tint="#FFFFFF" />
        </Pressable>
        <IconButton name="fast-forward-15" label="Forward 15 seconds" onPress={() => seek(shown + 15)} />
      </View>
      <T kind="strong" style={{ marginBottom: 8 }}>Speed</T>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {SPEEDS.map((v) => (
          <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: v === speed }} accessibilityLabel={`${v} times speed`} onPress={() => { playlist.playbackRate = v; setSpeed(v); }} style={[st.speed, v === speed && { backgroundColor: color.ink }]}>
            <T kind="strong" maxFontSizeMultiplier={1.1} style={{ fontSize: 14, color: v === speed ? "#FFFFFF" : color.ink }}>{v}x</T>
          </Pressable>
        ))}
      </View>
      {picker}
    </Screen>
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
    <View {...pan} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessible accessibilityRole="adjustable" accessibilityLabel="Playback position" accessibilityValue={{ text: `${formatTime(value)} of ${formatTime(max)}` }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]} onAccessibilityAction={(e) => onSeek(value + (e.nativeEvent.actionName === "increment" ? 15 : -15))} style={{ height: 44, justifyContent: "center" }}>
      <View pointerEvents="none" style={{ height: 8, borderRadius: 4, backgroundColor: color.line }}><View style={{ width: at, height: 8, borderRadius: 4, backgroundColor: color.ribbon }} /></View>
      <View pointerEvents="none" style={[st.thumb, { left: at }]} />
    </View>
  );
}
const st = StyleSheet.create({
  cover: { width: 200, height: 250, alignSelf: "center", borderRadius: 14, borderTopLeftRadius: 4, borderBottomLeftRadius: 4, borderLeftWidth: 12, borderLeftColor: "rgba(27,42,74,0.35)", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 24 },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 28, marginVertical: 20 },
  play: { width: 80, height: 80, borderRadius: 40, backgroundColor: color.ribbon, alignItems: "center", justifyContent: "center" },
  speed: { flex: 1, minHeight: 44, borderRadius: 10, backgroundColor: color.card, alignItems: "center", justifyContent: "center" },
  language: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 60, paddingHorizontal: 16, paddingVertical: 8, marginBottom: 8, borderRadius: 14, borderWidth: 2, borderColor: color.line, backgroundColor: color.card },
  native: { fontSize: 18, lineHeight: 28, fontWeight: "600", color: color.ink },
  thumb: { position: "absolute", width: 22, height: 22, borderRadius: 11, marginLeft: -11, backgroundColor: color.ribbon, borderWidth: 3, borderColor: "#FFFFFF" },
});
