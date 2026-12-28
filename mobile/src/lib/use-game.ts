import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiFailure, messageOf } from "./api";
import { refreshProgress } from "./queries";
import type { GameProps, GameType, Outcome, Session } from "./types";

/** Runs one game. The server holds the rules, the answers and the saved state; this sends moves and shows what comes back. */
export function useGame(gameId: string) {
  const [session, setSession] = useState<Session | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(0);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const live = useRef<Session | null>(null);

  const start = useCallback(async (restart = false) => {
    setLoadError(null);
    setNotice(null);
    try {
      const next = await api<Session>("POST", `/games/${gameId}/start`, { restart });
      live.current = next;
      setOutcome(null);
      setSession(next);
    } catch (e) {
      setLoadError(e);
    }
  }, [gameId]);
  useEffect(() => {
    // Loading a session is the synchronisation this effect exists for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    start();
  }, [start]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const send = useCallback(async (move: Record<string, unknown>) => {
    const current = live.current;
    // A move made just before the game ended has nothing left to do.
    if (!current || current.finished) return null;
    try {
      const next = await api<Session>("POST", `/games/${gameId}/submit`, { sessionId: current.sessionId, move });
      live.current = next;
      setSession(next);
      setNotice(null);
      return { view: next.view, feedback: next.feedback ?? {}, finished: next.finished };
    } catch (e) {
      if (e instanceof ApiFailure && e.code === "offline") {
        // The move may have reached the server, so reload the saved game instead of guessing.
        const saved = await api<Session>("POST", `/games/${gameId}/start`, {}).catch(() => null);
        if (saved?.sessionId === current.sessionId) {
          live.current = saved;
          setSession(saved);
        }
      }
      setNotice(messageOf(e));
      return null;
    }
  }, [gameId]);
  /** Moves are sent one after another, in the order they were made, so the player never has to wait to make the next one. */
  const play = useCallback<GameProps<GameType>["play"]>((move) => {
    pending.current++;
    setBusy(true);
    const sent = line.current.then(() => send(move));
    line.current = sent;
    return sent.finally(() => {
      if (!--pending.current) setBusy(false);
    });
  }, [send]);

  const complete = useCallback(async () => {
    if (!live.current) return;
    setBusy(true);
    try {
      await line.current;
      setOutcome(await api<Outcome>("POST", `/games/${gameId}/complete`, { sessionId: live.current.sessionId }));
      refreshProgress();
    } catch (e) {
      setNotice(messageOf(e));
    } finally {
      setBusy(false);
    }
  }, [gameId]);

  return { session, outcome, loadError, notice, busy, start, play, complete };
}
