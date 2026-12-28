"use client";
import { useState } from "react";

export function Copy({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return <button type="button" aria-label={`Copy the ${label}`} onClick={() => copy().catch(() => {})}><span aria-live="polite">{copied ? "Copied" : "Copy"}</span></button>;
}
