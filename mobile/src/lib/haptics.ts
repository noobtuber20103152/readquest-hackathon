import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

const run = (f: () => Promise<void>) => {
  if (Platform.OS !== "web") f().catch(() => {});
};
export const tap = () => run(() => Haptics.selectionAsync());
export const good = () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
export const bad = () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
