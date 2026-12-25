import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioSource } from "expo-audio";
import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { api, API_URL, authHeader } from "./api";

export type AudioGame = "rap" | "antakshari" | "spotlie";
const BEATS = {
  rap: { source: require("../../assets/sounds/rap-beat.wav"), bpm: 90 },
  antakshari: { source: require("../../assets/sounds/antakshari-beat.wav"), bpm: 100 },
  spotlie: { source: require("../../assets/sounds/story-score.wav"), bpm: 72 },
};
const EFFECTS = {
  drop: require("../../assets/sounds/drop.wav"), right: require("../../assets/sounds/right.wav"),
  wrong: require("../../assets/sounds/wrong.wav"), buzz: require("../../assets/sounds/buzz.wav"),
};
/** How loud the loop is while the voice speaks, while the player thinks, and while the microphone is open. */
export const LEVEL = { voice: 0.3, answer: 0.7, mic: 0.06 } as const;

/** Thrown inside a performance when it is stopped, so nothing after that point runs. */
class Stopped extends Error {}
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A signed link plays anywhere. Otherwise the API relays the audio and needs the reader's token. */
export async function playable({ url, needsAuth }: { url: string; needsAuth: boolean }): Promise<AudioSource> {
  if (!needsAuth) return { uri: url };
  const uri = API_URL + url;
  const headers = await authHeader();
  if (Platform.OS !== "web") return { uri, headers };
  // Browsers can't add headers to an audio element, so fetch the file first.
  return { uri: URL.createObjectURL(await (await fetch(uri, { headers })).blob()) };
}

/**
 * Plays an audio game: a looping beat, spoken lines that start on the beat, and effects.
 * If a line can't be recorded or loaded, its words still light up at reading speed, so every game works without sound.
 */
export class Band {
  readonly bpm: number;
  private beat: AudioPlayer | null = null;
  private effects = new Map<string, AudioPlayer>();
  private lines = new Map<string, Promise<AudioPlayer | null>>();
  private run = 0;
  private rate = 1;
  private held = false;
  private current: AudioPlayer | null = null;
  private progress = 0;
  private listeners = new Set<() => void>();

  constructor(private game: AudioGame, private gameId: string, private sessionId: string) {
    this.bpm = BEATS[game].bpm;
  }
  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  };
  /** How much of the current line has been spoken, 0 to 1. */
  getProgress = () => this.progress;
  private report(p: number) {
    this.progress = p;
    this.listeners.forEach((f) => f());
  }

  /** Runs a performance over the beat. Resolves when it ends or is stopped. */
  async start(perform: () => Promise<void>, { recording = false } = {}) {
    this.stop();
    const mine = ++this.run;
    try {
      await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: "doNotMix", allowsRecording: recording }).catch(() => {});
      this.check(mine);
      this.beat ??= createAudioPlayer(BEATS[this.game].source, { updateInterval: 1000 });
      for (const [name, source] of Object.entries(EFFECTS)) if (!this.effects.has(name)) this.effects.set(name, createAudioPlayer(source));
      this.beat.loop = true;
      this.level(LEVEL.answer);
      this.tempo(this.rate);
      await this.beat.seekTo(0).catch(() => {});
      this.check(mine);
      this.beat.play();
      await perform();
    } catch (e) {
      if (!(e instanceof Stopped)) throw e;
    } finally {
      if (this.run === mine) this.stop();
    }
  }
  stop() {
    this.run++;
    this.held = false;
    this.beat?.pause();
    this.current?.pause();
    this.current = null;
  }
  close() {
    this.stop();
    this.beat?.remove();
    this.beat = null;
    this.effects.forEach((p) => p.remove());
    this.effects.clear();
    for (const line of this.lines.values()) line.then((p) => p?.remove());
    this.lines.clear();
  }
  private check(mine: number) {
    if (this.run !== mine) throw new Stopped();
  }
  /** For work the band can't interrupt itself, such as a recording: true once this performance has been stopped. */
  stopper() {
    const mine = this.run;
    return () => this.run !== mine;
  }
  async wait(ms: number) {
    const mine = this.run;
    await pause(ms);
    this.check(mine);
  }
  /** Waits for something else, such as a tap or the server, and ends the performance if it was stopped meanwhile. */
  async until<T>(work: Promise<T>): Promise<T> {
    const mine = this.run;
    const value = await work;
    this.check(mine);
    return value;
  }

  level(volume: number) {
    if (this.beat) this.beat.volume = volume;
  }
  tempo(rate: number) {
    this.rate = rate;
    this.beat?.setPlaybackRate(rate, "high");
  }
  effect(name: keyof typeof EFFECTS) {
    const p = this.effects.get(name);
    if (!p) return;
    p.seekTo(0).then(() => p.play()).catch(() => {});
  }
  /** Freezes the voice mid-line, and lets it go on from the same place. */
  hold(on: boolean) {
    this.held = on;
    if (on) this.current?.pause();
    else this.current?.play();
  }
  /** Waits for the next moment the loop reaches a multiple of this many beats. */
  async onBeat(every: number) {
    if (!this.beat?.playing) return;
    const span = (every * 60) / this.bpm;
    const into = this.beat.currentTime % span;
    if (into > 0.08) await this.wait(((span - into) / this.rate) * 1000);
  }

  /** Gets a line ready ahead of time, so it can start exactly on the beat. */
  prepare(key: string): Promise<AudioPlayer | null> {
    const known = this.lines.get(key);
    if (known) return known;
    const line = (async () => {
      try {
        const found = await api<{ url: string; needsAuth: boolean }>("GET", `/games/${this.gameId}/lines/${key}?session=${this.sessionId}`);
        const player = createAudioPlayer(await playable(found), { updateInterval: 250 });
        for (let i = 0; i < 160 && !player.isLoaded; i++) await pause(50);
        if (player.isLoaded) return player;
        player.remove();
      } catch {
        // Handled below: the words are shown instead.
      }
      this.lines.delete(key); // Worth another try next time.
      return null;
    })();
    this.lines.set(key, line);
    return line;
  }
  /** Speaks a line, starting on the beat. */
  async say(key: string, text: string, { every = 4 } = {}) {
    const mine = this.run;
    this.report(0);
    const player = await this.until(this.prepare(key));
    if (player) await this.until(player.seekTo(0).catch(() => {}));
    await this.onBeat(every);
    this.level(LEVEL.voice);
    if (player) {
      this.current = player;
      if (!this.held) player.play();
      let begun = false;
      let last = -1;
      let still = 0;
      for (;;) {
        await this.wait(50);
        if (this.held) continue;
        const { currentTime, duration, playing } = player;
        if (duration > 0) this.report(Math.min(1, currentTime / duration));
        begun ||= playing && currentTime > 0;
        still = currentTime === last ? still + 50 : 0;
        last = currentTime;
        if ((begun && !playing) || (duration > 0 && currentTime >= duration - 0.03) || still > 4000) break;
      }
      this.current = null;
    } else {
      const total = 700 + text.split(/\s+/).length * 330;
      for (let at = 0; at < total; ) {
        await this.wait(50);
        if (this.held) continue;
        at += 50;
        this.report(at / total);
      }
    }
    this.check(mine);
    this.report(1);
    this.level(LEVEL.answer);
  }
}

/** One band per game session. It goes quiet when the app is left, and is put away with the screen. */
export function useBand(game: AudioGame, gameId: string, sessionId: string, onAway: () => void) {
  const [band] = useState(() => new Band(game, gameId, sessionId));
  useEffect(() => () => band.close(), [band]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "background") return;
      band.stop();
      onAway();
    });
    return () => sub.remove();
  }, [band, onAway]);
  return band;
}
