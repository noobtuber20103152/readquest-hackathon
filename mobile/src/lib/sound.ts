import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { getPrefs } from "./prefs";

const SOUNDS = {
  win: require("../../assets/sounds/win.wav"), perfect: require("../../assets/sounds/perfect.wav"), open: require("../../assets/sounds/open.wav"), level: require("../../assets/sounds/level.wav"),
};
const players = new Map<string, AudioPlayer>();
/** Plays a short celebration. It stays quiet when the phone is on silent or the reader has turned sounds off. */
export async function celebrate(name: keyof typeof SOUNDS) {
  if (!getPrefs().sounds) return;
  try {
    await setAudioModeAsync({ playsInSilentMode: false, shouldPlayInBackground: false, interruptionMode: "mixWithOthers" });
    let player = players.get(name);
    if (!player) players.set(name, (player = createAudioPlayer(SOUNDS[name])));
    await player.seekTo(0);
    player.play();
  } catch {
    // A missing sound never matters.
  }
}
