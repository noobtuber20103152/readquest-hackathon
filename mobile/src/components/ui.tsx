import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { messageOf } from "@/lib/api";
import { t } from "@/lib/i18n";
import { color, font, type IconName, themed } from "@/lib/theme";

const text = themed(() => ({
  title: { fontFamily: font.heavy, fontSize: 30, lineHeight: 38, color: color.ink },
  heading: { fontFamily: font.display, fontSize: 21, lineHeight: 28, color: color.ink },
  body: { fontFamily: font.body, fontSize: 16, lineHeight: 24, color: color.ink },
  strong: { fontFamily: font.strong, fontSize: 16, lineHeight: 24, color: color.ink },
  small: { fontFamily: font.body, fontSize: 14, lineHeight: 20, color: color.soft },
}));
export function T({ kind = "body", style, ...props }: TextProps & { kind?: keyof typeof text; style?: StyleProp<TextStyle> }) {
  return <Text accessibilityRole={kind === "title" || kind === "heading" ? "header" : undefined} {...props} style={[text[kind], style]} />;
}
export const Icon = ({ name, size = 22, tint = color.ink }: { name: IconName; size?: number; tint?: string }) => <MaterialCommunityIcons name={name} size={size} color={tint} />;

export function Button({ label, onPress, kind = "primary", icon, busy, disabled, style }: {
  label: string; onPress: () => void; kind?: "primary" | "plain" | "quiet"; icon?: IconName; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const words = t(label);
  const tint = kind === "primary" ? "#FFFFFF" : kind === "plain" ? color.ink : color.ribbon;
  const off = disabled || busy;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} accessibilityLabel={words} disabled={off} onPress={onPress}
      style={({ pressed }) => [s.button, kind === "primary" && s.primary, kind === "plain" && s.plain, pressed && kind !== "quiet" && s.pressed, off && { opacity: 0.5 }, style]}>
      {busy ? <ActivityIndicator color={tint} /> : icon ? <Icon name={icon} tint={tint} size={20} /> : null}
      <Text style={[s.buttonText, { color: tint }]}>{words}</Text>
    </Pressable>
  );
}
export function IconButton({ name, label, onPress, tint, disabled }: { name: IconName; label: string; onPress: () => void; tint?: string; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(label)} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.iconButton, (pressed || disabled) && { opacity: 0.4 }]}>
      <Icon name={name} tint={tint} size={26} />
    </Pressable>
  );
}

export function Screen({ children, title, back, right, scroll = true, refresh, edges, background = color.page }: {
  children: ReactNode; title?: string; back?: boolean; right?: ReactNode; scroll?: boolean; refresh?: () => Promise<unknown>; edges?: ("top" | "bottom")[]; background?: string;
}) {
  const [refreshing, setRefreshing] = useState(false);
  const head = (back || right) && (
    <View style={s.head}>
      {back ? <IconButton name="chevron-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} /> : <View />}
      {right}
    </View>
  );
  const content = <>{title ? <T kind="title" style={{ marginBottom: 16 }}>{t(title)}</T> : null}{children}</>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: background }} edges={edges ?? (back ? ["top", "bottom"] : ["top"])}>
      {head}
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}
          refreshControl={refresh ? <RefreshControl refreshing={refreshing} tintColor={color.ribbon} onRefresh={() => { setRefreshing(true); refresh().finally(() => setRefreshing(false)); }} /> : undefined}>
          {content}
        </ScrollView>
      ) : <View style={[s.content, { flex: 1, paddingBottom: 0 }]}>{content}</View>}
    </SafeAreaView>
  );
}

/** Loading and error states for a query, so every screen handles both the same way. */
export function Pending({ error, retry, label = "Loading" }: { error: unknown; retry: () => void; label?: string }) {
  if (!error) return <View style={s.pending}><ActivityIndicator size="large" color={color.ribbon} accessibilityLabel={t(label)} /></View>;
  return (
    <View style={s.pending}>
      <Icon name="cloud-alert" size={44} tint={color.soft} />
      <T style={{ textAlign: "center", marginVertical: 12 }}>{t(messageOf(error))}</T>
      <Button label="Try again" onPress={retry} kind="plain" />
    </View>
  );
}
export function Empty({ icon, title, children, action }: { icon: IconName; title: string; children: string; action?: ReactNode }) {
  return (
    <View style={s.pending}>
      <Icon name={icon} size={56} tint={color.ribbon} />
      <T kind="heading" style={{ marginTop: 12, textAlign: "center" }}>{t(title)}</T>
      <T style={{ textAlign: "center", color: color.soft, marginTop: 4, marginBottom: 20, maxWidth: 300 }}>{t(children)}</T>
      {action}
    </View>
  );
}
export const Notice = ({ children, good }: { children: string; good?: boolean }) => (
  <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[s.notice, { backgroundColor: good ? color.leafPale : color.ribbonPale }]}>
    <Icon name={good ? "check-circle" : "alert-circle"} tint={good ? color.leaf : color.ribbon} size={20} />
    <T style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>{t(children)}</T>
  </View>
);
export function Bar({ value, tint = color.ribbon, label, height = 10 }: { value: number; tint?: string; label: string; height?: number }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={t(label)} accessibilityValue={{ min: 0, max: 100, now: Math.round(v) }} style={{ height, borderRadius: height, backgroundColor: color.line, overflow: "hidden" }}>
      <View style={{ width: `${v}%`, height, borderRadius: height, backgroundColor: tint }} />
    </View>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: 16 }}>
      <T kind="strong" style={{ marginBottom: 4, fontSize: 15 }}>{t(label)}</T>
      <TextInput accessibilityLabel={t(label)} placeholderTextColor={color.soft} {...props} placeholder={props.placeholder && t(props.placeholder)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={[s.input, focused && { borderColor: color.ink }]} />
    </View>
  );
}
export const s = themed(() => ({
  content: { padding: 20, paddingTop: 8, paddingBottom: 40, width: "100%", maxWidth: 640, alignSelf: "center" },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 8, minHeight: 48 },
  button: { minHeight: 50, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 10, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  primary: { backgroundColor: color.ribbon, borderBottomWidth: 4, borderBottomColor: "#A3123A" },
  plain: { backgroundColor: color.card, borderWidth: 2, borderColor: color.line },
  pressed: { transform: [{ translateY: 2 }] },
  buttonText: { fontFamily: font.display, fontSize: 18, lineHeight: 24 },
  iconButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  pending: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingVertical: 56 },
  notice: { flexDirection: "row", gap: 10, alignItems: "center", padding: 12, borderRadius: 10, marginBottom: 16 },
  input: { fontFamily: font.body, fontSize: 17, color: color.ink, backgroundColor: color.card, borderWidth: 2, borderColor: color.line, borderRadius: 10, paddingHorizontal: 14, minHeight: 50 },
  row: { flexDirection: "row", alignItems: "center" },
  section: { marginTop: 28, marginBottom: 10 },
}));
