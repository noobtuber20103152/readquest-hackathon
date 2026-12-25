import { AudioQuality, IOSOutputFormat, requestRecordingPermissionsAsync, useAudioRecorder, type RecordingOptions } from "expo-audio";
import { File } from "expo-file-system";
import { useCallback, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";

/** Small speech recordings: a few seconds is about 25 KB, so an answer uploads quickly. */
const SPEECH: RecordingOptions = {
  extension: ".m4a", sampleRate: 16000, numberOfChannels: 1, bitRate: 32000, isMeteringEnabled: true,
  android: { outputFormat: "mpeg4", audioEncoder: "aac", audioSource: "voice_recognition" },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.HIGH },
  web: { mimeType: "audio/webm", bitsPerSecond: 32000 },
};
/** A pause this long after speaking ends the answer. */
const QUIET_MS = 850;

async function base64Of(uri: string): Promise<string> {
  if (Platform.OS !== "web") return new File(uri).base64();
  const bytes = new Uint8Array(await (await fetch(uri)).arrayBuffer());
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text);
}

export interface Recording { type: "say"; audio: string; format: "m4a" | "webm" }

export function useMic() {
  const recorder = useAudioRecorder(SPEECH);
  const [level, setLevel] = useState(0);
  const finish = useRef(false);
  const open = useRef(false);

  const allow = useCallback(async () => (await requestRecordingPermissionsAsync().catch(() => null))?.granted ?? false, []);
  /** Ends the answer now and sends what was said. */
  const done = useCallback(() => { finish.current = true; }, []);
  /** Records until the player stops talking, calls `done`, or runs out of time. Null means nothing was said. */
  const listen = useCallback(async (maxMs: number, cancelled: () => boolean): Promise<Recording | null> => {
    if (open.current) return null;
    open.current = true;
    finish.current = false;
    let loudest = -160;
    let metered = false;
    try {
      await recorder.prepareToRecordAsync();
      recorder.record();
      const began = Date.now();
      let floor = 0;
      let heardAt = 0;
      while (Date.now() - began < maxMs && !finish.current && !cancelled()) {
        await new Promise((r) => setTimeout(r, 80));
        const db = recorder.getStatus().metering;
        if (db === undefined) continue;
        metered = true;
        floor = Math.min(floor, Math.max(-70, db));
        loudest = Math.max(loudest, db);
        setLevel(Math.max(0, Math.min(1, (db + 55) / 45)));
        if (db > Math.max(-42, floor + 10)) heardAt = Date.now();
        else if (heardAt && Date.now() - heardAt > QUIET_MS) break;
      }
      await recorder.stop();
      if (cancelled() || !recorder.uri || (metered && loudest < -52)) return null;
      return { type: "say", audio: await base64Of(recorder.uri), format: Platform.OS === "web" ? "webm" : "m4a" };
    } catch {
      return null;
    } finally {
      open.current = false;
      setLevel(0);
    }
  }, [recorder]);
  return useMemo(() => ({ allow, listen, done, level }), [allow, listen, done, level]);
}
