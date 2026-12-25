import { env, requireSetting } from "../env";
import { ProcessingError } from "../errors";
import { post, postJson } from "./fetch";
import type { ListeningProvider, SpeechProvider, SpeechStyle } from "./types";

// https://docs.sarvam.ai/api-reference-docs/text-to-speech/convert
const LOCALES: Record<string, string> = {
  en: "en-IN", hi: "hi-IN", bn: "bn-IN", gu: "gu-IN", kn: "kn-IN", ml: "ml-IN", mr: "mr-IN", or: "od-IN", pa: "pa-IN", ta: "ta-IN", te: "te-IN",
};

/** Bulbul v3 voices for each kind of performer. Other models have their own voices, so they use the one in the settings. */
const PERFORMERS = { rapper: "kabir", host: "priya", narrator: "varun" } as const;

class SarvamSpeech implements SpeechProvider {
  readonly name = "sarvam";
  readonly voice = env().SARVAM_TTS_SPEAKER;
  readonly maxChars = 2300; // The API accepts 2,500; number formatting can lengthen the text.
  supports(language: string) {
    return language in LOCALES;
  }
  async generateSpeech(text: string, language: string, style: SpeechStyle = {}) {
    const model = env().SARVAM_TTS_MODEL;
    const res = await postJson<{ audios: string[] }>(
      "Sarvam",
      `${env().SARVAM_BASE_URL}/text-to-speech`,
      { "api-subscription-key": requireSetting("SARVAM_API_KEY") },
      {
        text,
        language_code: LOCALES[language],
        model,
        speaker: style.voice && model === "bulbul:v3" ? PERFORMERS[style.voice] : this.voice,
        ...(style.pace && { pace: style.pace }),
        ...(style.expression && { temperature: style.expression }),
        speech_sample_rate: 24000,
        output_audio_codec: "mp3",
      },
    );
    if (!res.audios?.[0]) throw new ProcessingError("tts_failed", "Sarvam returned no audio.");
    return Buffer.from(res.audios[0], "base64");
  }
}
let provider: SpeechProvider | undefined;
export const speech = (): SpeechProvider => (provider ??= new SarvamSpeech());

// https://docs.sarvam.ai/api-reference-docs/speech-to-text/transcribe
class SarvamListening implements ListeningProvider {
  async transcribe(audio: Buffer, format: "m4a" | "webm" | "wav" | "mp3", keyterms: string[]) {
    const model = env().SARVAM_STT_MODEL;
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(audio)], { type: { m4a: "audio/mp4", webm: "audio/webm", wav: "audio/wav", mp3: "audio/mpeg" }[format] }), `answer.${format}`);
    form.set("model", model);
    // Roman letters throughout, so "honeycomb" and "rani makkhi" can both be compared with the chapter's words.
    form.set("mode", "translit");
    form.set("language_code", "unknown");
    if (model === "saaras:v4" && keyterms.length) form.set("keyterms", JSON.stringify(keyterms.slice(0, 50).map((t) => t.slice(0, 64))));
    // The player is waiting on the beat, so give up quickly.
    const res = await post<{ transcript?: string | null }>(
      "Sarvam", `${env().SARVAM_BASE_URL}/speech-to-text`, { "api-subscription-key": requireSetting("SARVAM_API_KEY") }, form, { timeoutMs: 12_000, retries: 1 },
    );
    return (res.transcript ?? "").trim();
  }
}
let listener: ListeningProvider | undefined;
export const listening = (): ListeningProvider => (listener ??= new SarvamListening());
