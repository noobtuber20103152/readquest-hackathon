import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, View } from "react-native";
import { Button, IconButton, Pending, Screen, T } from "@/components/ui";
import { useActivity } from "@/lib/activity";
import { useChapterText } from "@/lib/queries";
import { color, font } from "@/lib/theme";

const SIZES = [16, 18, 20, 23, 27];
const KEY = "reader-size";

export default function Read() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useChapterText(id);
  const [size, setSize] = useState(1);
  useActivity(id, "read", useIsFocused() && !!data);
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
        <IconButton name="format-font-size-decrease" label="Smaller text" disabled={size === 0} onPress={() => change(-1)} />
        <IconButton name="format-font-size-increase" label="Larger text" disabled={size === SIZES.length - 1} onPress={() => change(1)} />
      </View>}>
      {!data ? <Pending error={error} retry={refetch} /> : (
        <FlatList data={data.paragraphs} keyExtractor={(_, i) => String(i)} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}
          renderItem={({ item }) => <T selectable style={{ fontFamily: data.language === "en" ? font.reading : font.body, fontSize: px, lineHeight: px * 1.65, marginBottom: px * 0.9 }}>{item}</T>}
          ListFooterComponent={<Button icon="play" label="Play this chapter's games" onPress={() => router.dismissTo({ pathname: "/chapter/[id]", params: { id } })} style={{ marginTop: 12 }} />} />
      )}
    </Screen>
  );
}
