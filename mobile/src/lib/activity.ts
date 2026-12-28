import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { t } from "./i18n";
import { api } from "./api";

/** Counts seconds while `active` and the app is open, and reports them each minute and on leaving. */
export function useActivity(chapterId: string, kind: "read" | "listen", active: boolean) {
  const seconds = useRef(0);
  useEffect(() => {
    if (!active) return;
    const send = () => {
      if (seconds.current < 5) return;
      const amount = Math.min(1800, seconds.current);
      seconds.current = 0;
      api("POST", `/chapters/${chapterId}/activity`, { kind, seconds: amount }).catch(() => {});
    };
    const timer = setInterval(() => {
      if (kind === "listen" || AppState.currentState === "active") seconds.current++;
      if (seconds.current >= 60) send();
    }, 1000);
    return () => {
      clearInterval(timer);
      send();
    };
  }, [active, chapterId, kind]);
}
export function formatTime(total: number) {
  const s = Math.max(0, Math.round(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`;
}
export function formatDuration(seconds: number) {
  const m = Math.round(seconds / 60);
  return m < 60 ? t("{n} min", { n: m }) : t("{h} h {m} min", { h: Math.floor(m / 60), m: m % 60 });
}
