import * as Sharing from "expo-sharing";
import { useRef, useState, type ComponentRef } from "react";
import { Platform, Share, View } from "react-native";
import { captureRef } from "react-native-view-shot";
import { API_URL } from "@/lib/api";
import { t } from "@/lib/i18n";
import { color, font, GAMES, themed } from "@/lib/theme";
import type { Outcome } from "@/lib/types";
import { Button, Icon, Notice, T } from "./ui";

/** The website is served from the same address as the API, so a friend can get the app there. */
const SITE = API_URL.startsWith("https://") ? API_URL.replace(/^https:\/\//, "") : null;

/** A picture of a win, made to be sent to friends. */
export function ShareResult({ outcome: o }: { outcome: Outcome }) {
  const card = useRef<ComponentRef<typeof View>>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const g = GAMES[o.gameType];
  const share = async () => {
    setState("busy");
    try {
      const text = [t("I scored {score} in {game} on ReadQuest.", { score: o.score, game: g.name }), SITE ? `https://${SITE}` : ""].filter(Boolean).join(" ");
      if (Platform.OS === "web" || !(await Sharing.isAvailableAsync())) await Share.share({ message: text });
      else await Sharing.shareAsync(await captureRef(card, { format: "png", quality: 1, result: "tmpfile" }), { mimeType: "image/png", UTI: "public.png", dialogTitle: t("Share your result") });
      setState("idle");
    } catch (e) {
      // Closing the share sheet in a browser counts as an error there.
      setState((e as Error).name === "AbortError" ? "idle" : "failed");
    }
  };
  return (
    <View style={{ gap: 12 }}>
      <View ref={card} collapsable={false} style={[st.card, { backgroundColor: g.cloth }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Icon name={g.icon} size={30} tint={g.text} />
          <T kind="heading" style={{ color: g.text, flex: 1 }}>{g.name}</T>
          {o.perfect ? <Icon name="star" size={30} tint={g.text} /> : null}
        </View>
        <T style={{ fontFamily: font.heavy, fontSize: 92, lineHeight: 116, color: g.text }}>{o.score}</T>
        <T style={{ color: g.text, marginTop: -14 }}>{t("out of 100")}</T>
        {o.chapterTitle ? <T kind="strong" numberOfLines={2} style={{ color: g.text, marginTop: 14, fontSize: 18, lineHeight: 25 }}>{o.chapterTitle}</T> : null}
        {o.documentTitle ? <T numberOfLines={1} style={{ color: g.text }}>{o.documentTitle}</T> : null}
        <View style={st.foot}>
          <T kind="heading" style={{ color: "#FFFFFF" }}>ReadQuest</T>
          <T kind="small" style={{ color: "#FFFFFF" }}>{SITE ?? t("Read a chapter. Then play it.")}</T>
        </View>
      </View>
      {state === "failed" ? <Notice>The picture couldn&apos;t be shared. Try again.</Notice> : null}
      <Button kind="plain" icon="share-variant" label="Share your result" busy={state === "busy"} onPress={share} />
    </View>
  );
}
const st = themed(() => ({
  card: { borderRadius: 18, borderTopLeftRadius: 5, borderBottomLeftRadius: 5, borderLeftWidth: 12, borderLeftColor: "rgba(27,42,74,0.35)", padding: 20, overflow: "hidden" },
  foot: { marginTop: 18, marginHorizontal: -20, marginBottom: -20, paddingHorizontal: 20, paddingVertical: 12, backgroundColor: color.ribbon, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
}));
