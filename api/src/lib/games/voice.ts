import { normalize } from "./grounding";

/** Letters that Indian-English speech and romanised Hindi often swap, so "kolony" still counts as "colony". */
const sound = (s: string) =>
  s.replace(/ph/g, "f").replace(/[ckq]+/g, "k").replace(/z/g, "s").replace(/w/g, "v").replace(/(ee|ea|ie|y)/g, "i").replace(/oo/g, "u").replace(/(.)\1+/g, "$1");

export function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/** Longer words may be misheard by a letter or two. Short ones must sound the same. */
const slack = (length: number) => (length >= 9 ? 2 : length >= 5 ? 1 : 0);

/** How closely the answer was said: 0 is exact, higher is looser, and null means it wasn't said. */
export function heardAs(heard: string, answer: string): number | null {
  const tokens = normalize(heard).split(" ").filter(Boolean);
  const words = normalize(answer).split(" ").filter(Boolean);
  const want = words.join("");
  if (!tokens.length || !want) return null;
  let best: number | null = null;
  // Speech models split and join words freely ("honey comb"), so compare runs of words with the spaces removed.
  for (let size = 1; size <= words.length + 1; size++) {
    for (let i = 0; i + size <= tokens.length; i++) {
      const said = tokens.slice(i, i + size).join("");
      const singular = said.length > 4 && said === `${want}s` ? want : said;
      const gap = singular === want ? 0 : Math.min(distance(singular, want), sound(singular) === sound(want) ? 1 : Infinity);
      if ((gap <= slack(want.length) || (gap === 1 && sound(singular) === sound(want))) && (best === null || gap < best)) best = gap;
    }
  }
  return best;
}
export const saidAny = (heard: string, answers: string[]) => answers.some((a) => heardAs(heard, a) !== null);

/** For a whole step or sentence: at least half of its important words were said. */
export function saidMostOf(heard: string, sentence: string): boolean {
  const key = [...new Set(normalize(sentence).split(" ").filter((w) => w.length >= 4 && !COMMON.has(w)))];
  if (!key.length) return heardAs(heard, sentence) !== null;
  return key.filter((w) => heardAs(heard, w) !== null).length >= Math.max(1, Math.ceil(key.length / 2));
}
const COMMON = new Set(["about", "after", "before", "from", "into", "that", "their", "them", "then", "there", "they", "this", "through", "with", "when", "which", "while", "will", "have", "been", "were", "what"]);
