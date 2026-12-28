import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ComponentType } from "react";
import { Alert, BackHandler, Platform, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Antakshari } from "@/components/games/antakshari";
import { Connections } from "@/components/games/connections";
import { Crossword } from "@/components/games/crossword";
import { Hangman } from "@/components/games/hangman";
import { HOW_TO, HowTo } from "@/components/games/how-to";
import { Memory } from "@/components/games/memory";
import { Millionaire } from "@/components/games/millionaire";
import { OrderIt } from "@/components/games/order";
import { ConceptRap } from "@/components/games/rap";
import { Results } from "@/components/games/results";
import { SpotTheLie } from "@/components/games/spotlie";
import { WordSearch } from "@/components/games/wordsearch";
import { Wordle } from "@/components/games/wordle";
import { Button, Icon, IconButton, Notice, Pending, Screen, T } from "@/components/ui";
import { formatTime } from "@/lib/activity";
import { ApiFailure } from "@/lib/api";
import { t } from "@/lib/i18n";
import { color, GAMES } from "@/lib/theme";
import type { GameProps, GameType } from "@/lib/types";
import { useGame } from "@/lib/use-game";

const BOARDS: { [K in GameType]: ComponentType<GameProps<K>> } = {
  millionaire: Millionaire, wordle: Wordle, crossword: Crossword, memory: Memory, order: OrderIt, connections: Connections, hangman: Hangman, wordsearch: WordSearch,
  rap: ConceptRap, antakshari: Antakshari, spotlie: SpotTheLie,
};

export default function Play() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Game key={id} id={id} />;
}
function Game({ id }: { id: string }) {
  const { session, outcome, loadError, notice, busy, start, play, complete } = useGame(id);
  const [scrollable, setScrollable] = useState(true);
  const [explaining, setExplaining] = useState(false);
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { leave(); return true; });
    return () => sub.remove();
  }, []);
  if (!session) {
    return (
      <Screen back>
        <Pending error={loadError} retry={() => start()} />
        {loadError instanceof ApiFailure && loadError.code === "games_not_ready" ? <Button label="Open the chapter" onPress={() => router.replace({ pathname: "/chapter/[id]", params: { id: id.slice(0, id.lastIndexOf("-")) } })} /> : null}
      </Screen>
    );
  }
  if (outcome) return <Results outcome={outcome} onReplay={() => start(true)} />;
  const look = GAMES[session.gameType];
  const giveUp = () => {
    const quit = () => { play({ type: "giveUp" }); };
    if (Platform.OS === "web") {
      if (window.confirm(`${t("Give up this game?")} ${t("You'll see the answers and can play a new one.")}`)) quit();
    } else Alert.alert(t("Give up this game?"), t("You'll see the answers and can play a new one."), [{ text: t("Keep playing"), style: "cancel" }, { text: t("Give up"), style: "destructive", onPress: quit }]);
  };
  // `gameType` and `view` come from the same server response, so the board always matches its view.
  const Board = BOARDS[session.gameType] as ComponentType<GameProps<GameType>>;
  // Boards with their own dragging need the page to hold still.
  const drags = session.gameType === "order" || session.gameType === "wordsearch";
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.page }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 6 }}>
        <IconButton name="close" label="Save and leave" onPress={leave} />
        <View style={{ flex: 1 }}><T kind="heading" numberOfLines={1} adjustsFontSizeToFit>{look.name}</T></View>
        {HOW_TO[session.gameType] && !session.finished ? <IconButton name="help-circle-outline" label="How to win" onPress={() => setExplaining((e) => !e)} /> : null}
        {session.finished ? null : (
          <Pressable accessibilityRole="button" onPress={giveUp} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 48, paddingHorizontal: 10 }, pressed && { opacity: 0.5 }]}>
            <Icon name="flag-outline" size={22} tint={color.soft} />
            <T kind="strong" maxFontSizeMultiplier={1.2} style={{ color: color.soft, fontSize: 15 }}>{t("Give up")}</T>
          </Pressable>
        )}
      </View>
      <View style={{ height: 5, backgroundColor: look.cloth }} />
      <ScrollView scrollEnabled={scrollable} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 16, width: "100%", maxWidth: 560, alignSelf: "center" }}
        onTouchStart={drags ? () => setScrollable(true) : undefined}>
        {session.gameType === "memory" || session.gameType === "wordsearch" || session.gameType === "crossword" ? <Clock since={session.startedAt} stopped={session.finished} /> : null}
        {session.finished ? null : <HowTo game={session.gameType} open={explaining} onClose={() => setExplaining(false)} />}
        {notice ? <Notice>{notice}</Notice> : null}
        <Board key={session.sessionId} gameId={session.gameId} sessionId={session.sessionId} view={session.view} finished={session.finished} busy={busy} play={play} />
      </ScrollView>
      {session.finished ? <View style={{ padding: 16, width: "100%", maxWidth: 560, alignSelf: "center" }}><Button label="See your results" busy={busy} onPress={complete} /></View> : null}
    </SafeAreaView>
  );
}
function Clock({ since, stopped }: { since: string; stopped: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (stopped) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [stopped]);
  return <T kind="small" style={{ textAlign: "center", marginBottom: 6 }}>{formatTime((now - Date.parse(since)) / 1000)}</T>;
}
