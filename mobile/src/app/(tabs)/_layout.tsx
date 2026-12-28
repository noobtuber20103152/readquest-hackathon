import { Tabs } from "expo-router";
import { useEffect } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";
import { planReminders, syncDevice } from "@/lib/notifications";
import { usePrefs } from "@/lib/prefs";
import { queryClient, useDashboard } from "@/lib/queries";
import { color, font, type IconName } from "@/lib/theme";

const TABS: [name: string, title: string, icon: IconName][] = [
  ["index", "Home", "home-variant"], ["library", "My library", "bookshelf"], ["map", "Map", "map-marker-path"], ["profile", "Profile", "account-circle"],
];
export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();
  const { language, reminder } = usePrefs();
  const profile = useDashboard().data?.profile;
  const saved = profile?.language;
  const { streak, activeToday } = profile ?? {};
  // The language is chosen before signing in, so the account learns it here. An older API doesn't send one.
  useEffect(() => {
    if (saved === undefined || saved === language) return;
    api("PATCH", "/users/me", { language }).then(() => queryClient.invalidateQueries()).catch(() => {});
  }, [saved, language]);
  useEffect(() => {
    syncDevice();
  }, []);
  useEffect(() => {
    if (streak !== undefined && activeToday !== undefined) planReminders({ streak, activeToday });
  }, [streak, activeToday, reminder]);
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: color.ribbon, tabBarInactiveTintColor: color.soft, tabBarLabelStyle: { fontFamily: font.strong, fontSize: 11, lineHeight: 16 }, tabBarStyle: { height: 60 + bottom, paddingTop: 4, backgroundColor: color.card, borderTopColor: color.line } }}>
      {TABS.map(([name, title, icon]) => <Tabs.Screen key={name} name={name} options={{ title: t(title), tabBarIcon: ({ color: tint }) => <Icon name={icon} tint={String(tint)} size={25} /> }} />)}
      <Tabs.Screen name="quest" options={{ href: null }} />
    </Tabs>
  );
}
