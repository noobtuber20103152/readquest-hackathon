import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { t } from "@/lib/i18n";
import { isWorking } from "@/lib/queries";
import { color, font, GAMES, themed } from "@/lib/theme";
import type { Doc, GameType, ProcessingStatus } from "@/lib/types";
import { Bar, T } from "./ui";

const CLOTHS = (Object.keys(GAMES) as GameType[]).map((k) => GAMES[k]);
export const clothFor = (id: string) => CLOTHS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % CLOTHS.length];
export const STAGE: Record<ProcessingStatus, string> = {
  queued: "Waiting to start", extracting: "Reading the pages", detecting_chapters: "Finding the chapters", generating_content: "Making the games", generating_embeddings: "Indexing for search",
  completed: "Ready", failed: "Needs your attention",
};
export function Cover({ doc, size = 60 }: { doc: Pick<Doc, "id" | "title">; size?: number }) {
  const cloth = clothFor(doc.id);
  return (
    <View style={[st.cover, { width: size, height: size * 1.35, backgroundColor: cloth.cloth }]}>
      <Text maxFontSizeMultiplier={1} style={{ fontFamily: font.heavy, fontSize: size * 0.42, lineHeight: size * 0.6, color: cloth.text }}>{doc.title.trim()[0]?.toUpperCase() ?? "?"}</Text>
    </View>
  );
}
export function BookRow({ doc }: { doc: Doc }) {
  const working = isWorking(doc);
  const status = working ? `${t(STAGE[doc.processingStatus])}, ${doc.processingProgress}%` : doc.processingStatus === "failed" ? t("Couldn't be processed. Tap to see why.") : t("Chapters done: {n} of {of}", { n: doc.completedChapters, of: doc.totalChapters });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${doc.title}. ${status}`} onPress={() => router.push({ pathname: "/document/[id]", params: { id: doc.id } })} style={({ pressed }) => [st.row, pressed && { opacity: 0.7 }]}>
      <Cover doc={doc} />
      <View style={{ flex: 1 }}>
        <T kind="heading" numberOfLines={2} style={{ fontSize: 18, lineHeight: 23 }}>{doc.title}</T>
        <T kind="small" style={{ marginBottom: 6, color: doc.processingStatus === "failed" ? color.ribbon : color.soft }}>{doc.sample ? `${t("Sample book")}. ` : ""}{status}</T>
        {doc.processingStatus !== "failed" ? <Bar height={7} label={working ? "Processing" : "Book progress"} value={working ? doc.processingProgress : doc.completionPercentage} tint={working ? color.gold : color.ribbon} /> : null}
      </View>
    </Pressable>
  );
}
const st = themed(() => ({
  cover: { borderRadius: 6, borderTopLeftRadius: 2, borderBottomLeftRadius: 2, borderLeftWidth: 5, borderLeftColor: "rgba(27,42,74,0.35)", alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", gap: 14, alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.line },
}));
