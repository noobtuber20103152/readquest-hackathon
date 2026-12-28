import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Image, View } from "react-native";
import { Choice } from "@/components/games/stage";
import { Button, Field, IconButton, Notice, Screen, T } from "@/components/ui";
import { messageOf } from "@/lib/api";
import { t, tn } from "@/lib/i18n";
import { choosePhotos, MAX_PHOTOS, takePhoto, uploadPhotos, type Photo } from "@/lib/photos";
import { queryClient } from "@/lib/queries";
import { color, themed } from "@/lib/theme";

export default function Photos() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [name, setName] = useState("");
  const [language, setLanguage] = useState<"en" | "hi" | "other">("en");
  const room = MAX_PHOTOS - photos.length;
  const add = useMutation({ mutationFn: (from: "camera" | "album") => (from === "camera" ? takePhoto() : choosePhotos(room)), onSuccess: (more) => setPhotos((p) => [...p, ...more]) });
  const send = useMutation({
    mutationFn: () => uploadPhotos(photos, name, language === "other" ? undefined : language),
    onSuccess(id) {
      queryClient.invalidateQueries({ queryKey: ["library"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.replace({ pathname: "/document/[id]", params: { id } });
    },
  });
  const busy = add.isPending || send.isPending;
  const error = send.error ?? add.error;
  return (
    <Screen back title="Photos of pages">
      <T style={{ color: color.soft, marginBottom: 16 }}>{t("Take a clear photo of each page, in order. One full page of text is enough for a set of games.")}</T>
      {error ? <Notice>{messageOf(error)}</Notice> : null}
      {photos.length ? (
        <View style={st.grid}>
          {photos.map((p, i) => (
            <View key={p.uri} style={st.page}>
              <Image source={{ uri: p.uri }} accessibilityLabel={t("Page {n}", { n: i + 1 })} style={st.photo} resizeMode="cover" />
              <View style={st.caption}>
                <T kind="strong">{i + 1}</T>
                <IconButton name="trash-can-outline" label={t("Remove page {n}", { n: i + 1 })} disabled={busy} onPress={() => setPhotos((all) => all.filter((x) => x !== p))} />
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {room > 0 ? (
        <View style={{ gap: 10 }}>
          <Button kind={photos.length ? "plain" : "primary"} icon="camera" label={photos.length ? "Take the next page" : "Take a photo"} disabled={busy} onPress={() => add.mutate("camera")} />
          <Button kind="plain" icon="image-multiple" label="Choose from your photos" disabled={busy} onPress={() => add.mutate("album")} />
        </View>
      ) : <T kind="small">{t("That's the most pages you can add at once.")}</T>}
      {photos.length ? (
        <View style={{ marginTop: 28 }}>
          <Field label="Name" value={name} onChangeText={setName} placeholder="My pages" maxLength={80} />
          <Choice label="Language on the pages" value={language} onChange={setLanguage}
            options={[{ value: "en", label: "English", icon: "alphabetical" }, { value: "hi", label: "Hindi", icon: "abugida-devanagari" }, { value: "other", label: "Other", icon: "translate" }]} />
          <Button label={send.isPending ? "Sending your pages" : tn(photos.length, "Make games from 1 page", "Make games from {n} pages")} busy={send.isPending} disabled={busy} onPress={() => send.mutate()} style={{ marginTop: 20 }} />
        </View>
      ) : null}
    </Screen>
  );
}
const st = themed(() => ({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 16 },
  page: { width: 104, borderRadius: 10, overflow: "hidden", backgroundColor: color.card, borderWidth: 2, borderColor: color.line },
  photo: { width: "100%", height: 132 },
  caption: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 12 },
}));
