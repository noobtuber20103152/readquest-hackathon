import { Baloo2_700Bold, Baloo2_800ExtraBold } from "@expo-google-fonts/baloo-2";
import { Hind_400Regular, Hind_600SemiBold } from "@expo-google-fonts/hind";
import { Literata_400Regular } from "@expo-google-fonts/literata";
import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Empty, Screen } from "@/components/ui";
import { AuthProvider, useAuth } from "@/lib/auth";
import { isConfigured } from "@/lib/firebase";
import { queryClient } from "@/lib/queries";
import { color } from "@/lib/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

function Routes() {
  const { user, ready } = useAuth();
  const [loaded, failed] = useFonts({ Baloo2_700Bold, Baloo2_800ExtraBold, Hind_400Regular, Hind_600SemiBold, Literata_400Regular });
  const show = ready && (loaded || !!failed);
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
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.page } }}>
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
        <Stack.Screen name="settings" />
      </Stack.Protected>
    </Stack>
  );
}
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="dark" />
          <Routes />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
