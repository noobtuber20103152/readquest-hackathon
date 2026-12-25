import { useCallback, useRef } from "react";

/** Lets a performance wait for the player: `ask` resolves with the first answer given, or null when time runs out. */
export function useAnswer<T>() {
  const waiting = useRef<((value: T | null) => void) | null>(null);
  const give = useCallback((value: T) => waiting.current?.(value), []);
  const ask = useCallback((ms: number) => new Promise<T | null>((resolve) => {
    waiting.current?.(null); // An earlier question that was answered some other way.
    const settle = (value: T | null) => {
      clearTimeout(timer);
      if (waiting.current === settle) waiting.current = null;
      resolve(value);
    };
    const timer = setTimeout(() => settle(null), ms);
    waiting.current = settle;
  }), []);
  return { ask, give };
}
