import { Baloo2_700Bold, Baloo2_800ExtraBold } from "@expo-google-fonts/baloo-2";
import { Hind_400Regular, Hind_600SemiBold } from "@expo-google-fonts/hind";
import { Literata_400Regular } from "@expo-google-fonts/literata";
import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { Fragment, useEffect, useState } from "react";
import { AppState } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ChooseLanguage } from "@/components/choose-language";
import { Empty, Screen } from "@/components/ui";
import { AuthProvider, useAuth } from "@/lib/auth";
import { isConfigured } from "@/lib/firebase";
import { listenForTaps } from "@/lib/notifications";
import { loadPrefs, useLook, usePrefs } from "@/lib/prefs";
import { queryClient } from "@/lib/queries";
import { color, isDark } from "@/lib/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

function Routes() {
  const { user, ready } = useAuth();
  const [loaded, failed] = useFonts({ Baloo2_700Bold, Baloo2_800ExtraBold, Hind_400Regular, Hind_600SemiBold, Literata_400Regular });
  const [remembered, setRemembered] = useState(false);
  const { language } = usePrefs();
  const look = useLook();
  const show = ready && remembered && (loaded || !!failed);
  useEffect(() => {
    loadPrefs().then(() => setRemembered(true));
  }, []);
  const reading = show && !!user && !!language;
  useEffect(() => (reading ? listenForTaps() : undefined), [reading]);
  useEffect(() => {
    if (show) SplashScreen.hideAsync().catch(() => {});
  }, [show]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => focusManager.setFocused(state === "active"));
    return () => sub.remove();
  }, []);
  if (!show) return null;
  if (!isConfigured) {
    return (
      <Screen>
        <Empty icon="cog" title="Connect Firebase first">Copy mobile/.env.example to mobile/.env, fill in your Firebase web app settings, then restart Expo.</Empty>
      </Screen>
    );
  }
  if (!language) return <Fragment key={look}><StatusBar style={isDark() ? "light" : "dark"} /><ChooseLanguage /></Fragment>;
  return (
    <>
    <StatusBar key={look} style={isDark() ? "light" : "dark"} />
    {/* A new language or theme draws each screen again, but keeps the reader where they are. */}
    <Stack screenLayout={({ children }) => <Fragment key={look}>{children}</Fragment>} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.page } }}>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="document/[id]" />
        <Stack.Screen name="chapter/[id]" />
        <Stack.Screen name="read/[id]" />
        <Stack.Screen name="listen/[id]" />
        <Stack.Screen name="play/[id]" options={{ gestureEnabled: false }} />
        <Stack.Screen name="photos" />
        <Stack.Screen name="stats" />
        <Stack.Screen name="search" />
        <Stack.Screen name="revise" options={{ gestureEnabled: false }} />
        <Stack.Screen name="settings" />
      </Stack.Protected>
    </Stack>
    </>
  );
}
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Routes />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
