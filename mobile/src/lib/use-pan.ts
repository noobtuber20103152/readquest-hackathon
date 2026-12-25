import { useLayoutEffect, useRef, useState } from "react";
import { PanResponder } from "react-native";

export interface PanHandlers {
  enabled: boolean;
  /** Position inside the view. */
  onStart(x: number, y: number): void;
  onMove(dx: number, dy: number): void;
  onEnd(dx: number, dy: number): void;
  onCancel(): void;
}
/** One drag gesture that keeps going until release and always calls the newest handlers. */
export function usePan(handlers: PanHandlers) {
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  // The ref is only read inside gesture callbacks, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => latest.current.enabled,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (e) => latest.current.onStart(e.nativeEvent.locationX, e.nativeEvent.locationY),
    onPanResponderMove: (_, g) => latest.current.onMove(g.dx, g.dy),
    onPanResponderRelease: (_, g) => latest.current.onEnd(g.dx, g.dy),
    onPanResponderTerminate: () => latest.current.onCancel(),
  }));
  return pan.panHandlers;
}
