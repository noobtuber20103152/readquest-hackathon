import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { Appearance } from "react-native";
import { applyLanguage } from "./i18n";
import { applyTheme } from "./theme";

export interface Prefs {
  /** The app's language, and the one new books open in. Null until the reader chooses. */
  language: string | null;
  theme: "light" | "dark" | "phone";
  sounds: boolean;
  /** An evening reminder on days without any reading or play. */
  reminder: boolean;
  bookReady: boolean;
  /** Games whose rules have been shown. */
  learned: string[];
}
const KEY = "prefs";
let prefs: Prefs = { language: null, theme: "phone", sounds: true, reminder: true, bookReady: true, learned: [] };
let look = 0;
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
const night = () => (prefs.theme === "phone" ? Appearance.getColorScheme() === "dark" : prefs.theme === "dark");
function show() {
  applyTheme(night());
  applyLanguage(prefs.language ?? "en");
  look++;
}

export const getPrefs = () => prefs;
export function setPrefs(change: Partial<Prefs>) {
  const before = prefs;
  prefs = { ...prefs, ...change };
  if (before.language !== prefs.language || before.theme !== prefs.theme) show();
  AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => {});
  listeners.forEach((f) => f());
}
/** Runs once, before the first screen is drawn. */
export async function loadPrefs() {
  try {
    const saved = await AsyncStorage.getItem(KEY);
    if (saved) prefs = { ...prefs, ...JSON.parse(saved) };
  } catch {
    // The defaults work.
  }
  show();
  Appearance.addChangeListener(() => {
    if (prefs.theme !== "phone") return;
    show();
    listeners.forEach((f) => f());
  });
}
export const usePrefs = () => useSyncExternalStore(subscribe, getPrefs, getPrefs);
/** Changes with the language and the theme. Screens keyed by it are drawn again from the start. */
export const useLook = () => useSyncExternalStore(subscribe, () => look, () => look);
