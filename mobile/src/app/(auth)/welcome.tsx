import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Shelf } from "@/components/shelf";
import { Button, Icon, T } from "@/components/ui";
import { t } from "@/lib/i18n";
import { color, type IconName, themed } from "@/lib/theme";

const SEEN = "onboarding-seen";
const PAGES: { title: string; body: string; icon?: IconName }[] = [
  { title: "Stop reading and forgetting", body: "ReadQuest turns your books into games, so what you read stays with you." },
  { title: "Bring your own books", body: "Add a PDF, Word document or text file. It's split into chapters for you.", icon: "file-document-plus-outline" },
  { title: "Eleven games in every chapter", body: "Quizzes, crosswords, raps you finish out loud and more, all made from the pages you're reading.", icon: "puzzle-outline" },
  { title: "Follow the ribbon", body: "Win a few games to open the next chapter, and earn XP along the way.", icon: "bookmark-outline" },
];

export default function Welcome() {
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const last = page === PAGES.length - 1;
  // Returning readers skip the tour.
  useEffect(() => {
    AsyncStorage.getItem(SEEN).then((seen) => seen && router.replace("/sign-in")).catch(() => {});
  }, []);
  const leave = (to: "/sign-up" | "/sign-in") => {
    AsyncStorage.setItem(SEEN, "1").catch(() => {});
    router.push(to);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.page }}>
      <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32}
        onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {PAGES.map((p, i) => (
          <View key={p.title} style={[st.page, { width }]} accessibilityElementsHidden={i !== page} importantForAccessibility={i === page ? "auto" : "no-hide-descendants"}>
            <View style={st.art}>
              {p.icon ? <View style={st.badge}><Icon name={p.icon} size={92} tint="#FFFFFF" /></View> : <View style={{ width: Math.min(width - 56, 360) }} pointerEvents="none"><Shelf /></View>}
            </View>
            <T kind="title" style={{ fontSize: 34, lineHeight: 40 }}>{t(p.title)}</T>
            <T style={{ fontSize: 18, lineHeight: 27, color: color.soft, marginTop: 10 }}>{t(p.body)}</T>
          </View>
        ))}
      </ScrollView>
      <View style={st.foot}>
        <View style={st.dots} accessible accessibilityLabel={t("Page {n} of {of}", { n: page + 1, of: PAGES.length })}>
          {PAGES.map((p, i) => <View key={p.title} style={[st.dot, i === page && { width: 28, backgroundColor: color.ribbon }]} />)}
        </View>
        <Button label={last ? "Start your adventure" : "Next"} onPress={() => (last ? leave("/sign-up") : scroller.current?.scrollTo({ x: width * (page + 1), animated: true }))} />
        <Button kind="quiet" label="I already have an account" onPress={() => leave("/sign-in")} />
      </View>
    </SafeAreaView>
  );
}
const st = themed(() => ({
  page: { paddingHorizontal: 28, paddingTop: 24, paddingBottom: 24 },
  art: { flex: 1, justifyContent: "center", alignItems: "center", minHeight: 240 },
  badge: { width: 180, height: 220, borderRadius: 14, borderTopLeftRadius: 4, borderBottomLeftRadius: 4, borderLeftWidth: 12, borderLeftColor: "#A3123A", backgroundColor: color.ribbon, alignItems: "center", justifyContent: "center" },
  foot: { padding: 24, gap: 6, width: "100%", maxWidth: 480, alignSelf: "center" },
  dots: { flexDirection: "row", gap: 8, marginBottom: 14 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.line },
}));
