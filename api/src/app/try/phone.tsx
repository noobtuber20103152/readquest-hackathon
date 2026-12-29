"use client";
import { useEffect, useRef } from "react";
import s from "./try.module.css";

/** The app in a phone's frame. On a real phone the app takes the whole screen instead. */
export function Phone({ src }: { src: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (window.matchMedia("(max-width: 700px)").matches) window.location.replace(src);
    else frame.current!.src = src;
  }, [src]);
  return (
    <div className={s.phone}>
      <iframe ref={frame} title="The ReadQuest app" allow="microphone; camera; autoplay; clipboard-write; web-share" />
    </div>
  );
}
