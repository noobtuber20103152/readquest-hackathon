import type { ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { color } from "@/lib/theme";
import { Icon, IconButton, Screen, T } from "./ui";

export interface LanguageChoice {
  code: string;
  name: string;
  nativeName: string;
  /** What to say about it, such as "Ready". */
  note?: string;
}
export function LanguageList({ languages, original, selected, about, onChoose }: { languages: LanguageChoice[]; original: string; selected?: string; about: string; onChoose: (code: string) => void }) {
  return (
    <View accessibilityRole="radiogroup">
      <T kind="heading">Choose a language</T>
      <T style={{ color: color.soft, marginBottom: 12 }}>{about}</T>
      {languages.map((l) => {
        const note = [l.code === original ? "Book's language" : "", l.note].filter(Boolean).join(", ");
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
export const LanguageSheet = ({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) => (
  <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
    <Screen edges={["top", "bottom"]} right={<IconButton name="close" label="Close" onPress={onClose} />}>{children}</Screen>
  </Modal>
);
const st = StyleSheet.create({
  language: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 60, paddingHorizontal: 16, paddingVertical: 8, marginBottom: 8, borderRadius: 14, borderWidth: 2, borderColor: color.line, backgroundColor: color.card },
  native: { fontSize: 18, lineHeight: 28, fontWeight: "600", color: color.ink },
});
