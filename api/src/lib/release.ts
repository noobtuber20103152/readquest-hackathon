import saved from "./release.json";

/** The app that the website offers. `npm run release` in `mobile` fills in release.json after a build. */
export interface Release {
  url: string;
  version: string;
  /** Bytes, or null when the host didn't say. */
  size: number | null;
  builtAt: string;
  /** When Expo deletes the file, if it said. */
  expiresAt: string | null;
}
export const release = saved as Release | null;
