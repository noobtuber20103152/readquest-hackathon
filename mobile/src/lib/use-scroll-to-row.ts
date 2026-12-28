import { useCallback, useEffect, useRef } from "react";
import type { FlatList } from "react-native";

/** Opens a list at a row, even one far enough down that its height isn't known yet. */
export function useScrollToRow(row: number) {
  const list = useRef<FlatList<string>>(null);
  const tries = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const go = useCallback((index: number, animated = false) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => list.current?.scrollToIndex({ index, animated, viewPosition: 0.15 }), 60);
  }, []);
  useEffect(() => {
    if (row > 0) go(row);
    return () => clearTimeout(timer.current);
  }, [row, go]);
  const onScrollToIndexFailed = useCallback(({ index, averageItemLength }: { index: number; averageItemLength: number }) => {
    if (tries.current++ > 12) return;
    list.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
    go(index);
  }, [go]);
  return { list, go, onScrollToIndexFailed };
}
