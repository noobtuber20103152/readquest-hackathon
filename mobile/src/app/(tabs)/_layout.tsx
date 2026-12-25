import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui";
import { color, font, type IconName } from "@/lib/theme";

const TABS: [name: string, title: string, icon: IconName][] = [
  ["index", "Home", "home-variant"], ["library", "My Library", "bookshelf"], ["map", "Map", "map-marker-path"], ["quest", "Daily Quest", "flag-variant"], ["profile", "Profile", "account-circle"],
];
export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: color.ribbon, tabBarInactiveTintColor: color.soft, tabBarLabelStyle: { fontFamily: font.strong, fontSize: 11, lineHeight: 16 }, tabBarStyle: { height: 60 + bottom, paddingTop: 4, backgroundColor: color.card, borderTopColor: color.line } }}>
      {TABS.map(([name, title, icon]) => <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color: tint }) => <Icon name={icon} tint={String(tint)} size={25} /> }} />)}
    </Tabs>
  );
}
