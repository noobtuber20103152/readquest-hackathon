import Constants, { ExecutionEnvironment } from "expo-constants";
import { router } from "expo-router";
import { Platform } from "react-native";
import { api } from "./api";
import { t } from "./i18n";
import { getPrefs } from "./prefs";

/** Browsers and Expo Go on Android can't show these. Loading the package there throws, so it is loaded on demand. */
export const canNotify = Platform.OS !== "web" && !(Platform.OS === "android" && Constants.executionEnvironment === ExecutionEnvironment.StoreClient);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const notifications = () => require("expo-notifications") as typeof import("expo-notifications");

const REMINDER_HOUR = 19;
/** Reminders stop after a week away, so they never turn into nagging. */
const DAYS_AHEAD = 7;
let token: string | null = null;

export async function hasPermission() {
  return canNotify && (await notifications().getPermissionsAsync().catch(() => null))?.granted === true;
}
/** Asks once. The phone remembers a "no", and only its settings can change that. */
export async function askPermission() {
  if (!canNotify) return false;
  if (!(await hasPermission()) && !(await notifications().requestPermissionsAsync().catch(() => null))?.granted) return false;
  await syncDevice();
  return true;
}

/** Tells the server which phone to reach when a book is ready, or to stop. */
export async function syncDevice() {
  if (!(await hasPermission())) return;
  const N = notifications();
  if (Platform.OS === "android") {
    await N.setNotificationChannelAsync("books", { name: t("Books that are ready"), importance: N.AndroidImportance.DEFAULT }).catch(() => {});
    await N.setNotificationChannelAsync("streak", { name: t("Daily reminder"), importance: N.AndroidImportance.DEFAULT }).catch(() => {});
  }
  if (!getPrefs().bookReady) return forgetDevice();
  try {
    token = (await N.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId })).data;
    await api("POST", "/users/me/push", { token });
  } catch {
    // Without Firebase set up in the build there is no token. The daily reminder still works.
  }
}
export async function forgetDevice() {
  if (!token) return;
  await api("DELETE", "/users/me/push", { token }).catch(() => {});
  token = null;
}

/** Sets the coming evenings' reminders afresh. Today's is left out once the reader has read or played. */
export async function planReminders({ streak, activeToday }: { streak: number; activeToday: boolean }) {
  if (!(await hasPermission())) return;
  const N = notifications();
  try {
    await N.cancelAllScheduledNotificationsAsync();
    if (!getPrefs().reminder) return;
    for (let day = activeToday ? 1 : 0; day < DAYS_AHEAD; day++) {
      const date = new Date();
      date.setDate(date.getDate() + day);
      date.setHours(REMINDER_HOUR, 0, 0, 0);
      if (date.getTime() < Date.now() + 60_000) continue;
      // Only the next one can promise a streak. After a missed day it would be wrong.
      const alive = streak > 0 && day === (activeToday ? 1 : 0);
      await N.scheduleNotificationAsync({
        content: { title: alive ? t("Keep your {n}-day streak", { n: streak }) : t("Two minutes with your book?"), body: t("One quick game is enough for today.") },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date, channelId: "streak" },
      });
    }
  } catch {
    // Reminders are a nicety.
  }
}
export async function clearReminders() {
  if (canNotify) await notifications().cancelAllScheduledNotificationsAsync().catch(() => {});
}

/** Shows messages while the app is open, and opens the right book when one is tapped. */
export function listenForTaps() {
  if (!canNotify) return () => {};
  const N = notifications();
  N.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
  const open = (response: import("expo-notifications").NotificationResponse | null) => {
    const id = response?.notification.request.content.data?.documentId;
    if (typeof id === "string") router.push({ pathname: "/document/[id]", params: { id } });
  };
  // The tap that started the app came before anything was listening.
  open(N.getLastNotificationResponse());
  N.clearLastNotificationResponse();
  const sub = N.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
