import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { AdventureMap } from "@/components/adventure-map";
import { Bar, Empty, Pending, Screen, T } from "@/components/ui";
import { UploadButton } from "@/components/upload";
import { isWorking, useBook, useLibrary } from "@/lib/queries";
import { color } from "@/lib/theme";

export default function MapTab() {
  const library = useLibrary();
  const books = library.data?.filter((d) => d.processingStatus === "completed" || (isWorking(d) && !!d.currentChapterId)) ?? [];
  const [chosen, setChosen] = useState<string>();
  const current = books.find((b) => b.id === chosen) ?? books.find((b) => b.completionPercentage < 100) ?? books[0];
  const book = useBook(current?.id);
  if (!library.data) return <Screen><Pending error={library.error} retry={library.refetch} /></Screen>;
  if (!current) {
    return (
      <Screen title="Adventure map">
        <Empty icon="map-marker-path" title="No map yet" action={library.data.length ? undefined : <UploadButton />}>{library.data.length ? "Your map appears here as soon as a book's first chapter is ready." : "Add a book and its chapters become the stops on your map."}</Empty>
      </Screen>
    );
  }
  return (
    <Screen scroll={false} background={color.sky}>
      <T kind="title" numberOfLines={2}>{current.title}</T>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center", marginTop: 4 }}>
        <View style={{ flex: 1 }}><Bar label="Book progress" value={current.completionPercentage} /></View>
        <T kind="strong">{current.completionPercentage}%</T>
      </View>
      {books.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 12 }} contentContainerStyle={{ gap: 8 }}>
          {books.map((b) => (
            <Pressable key={b.id} accessibilityRole="button" accessibilityState={{ selected: b.id === current.id }} onPress={() => setChosen(b.id)}
              style={{ paddingHorizontal: 14, minHeight: 44, justifyContent: "center", borderRadius: 10, backgroundColor: b.id === current.id ? color.ink : color.card, maxWidth: 200 }}>
              <T kind="strong" numberOfLines={1} style={{ fontSize: 15, color: b.id === current.id ? color.onInk : color.ink }}>{b.title}</T>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {book.data ? <AdventureMap key={current.id} chapters={book.data.chapters} /> : <Pending error={book.error} retry={book.refetch} />}
    </Screen>
  );
}
