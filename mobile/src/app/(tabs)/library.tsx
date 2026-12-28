import { router } from "expo-router";
import { FlatList, View } from "react-native";
import { BookRow } from "@/components/book-row";
import { Empty, IconButton, Pending, Screen, T } from "@/components/ui";
import { SampleButton, UploadButton } from "@/components/upload";
import { t } from "@/lib/i18n";
import { useLibrary } from "@/lib/queries";

export default function Library() {
  const { data, error, refetch, isRefetching } = useLibrary();
  return (
    <Screen scroll={false}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <T kind="title">{t("My library")}</T>
        {data?.length ? <IconButton name="magnify" label="Search inside your books" onPress={() => router.push("/search")} /> : null}
      </View>
      {!data ? <Pending error={error} retry={refetch} /> : !data.length ? (
        <Empty icon="bookshelf" title="Your shelf is empty" action={<View style={{ alignSelf: "stretch" }}><UploadButton /><SampleButton /></View>}>Add a PDF, Word document or text file, or photograph some pages.</Empty>
      ) : (
        <FlatList data={data} keyExtractor={(d) => d.id} renderItem={({ item }) => <BookRow doc={item} />} ListHeaderComponent={<UploadButton />} refreshing={isRefetching} onRefresh={refetch}
          showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }} />
      )}
    </Screen>
  );
}
