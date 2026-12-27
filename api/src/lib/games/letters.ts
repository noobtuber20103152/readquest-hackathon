/**
 * Word games in Indian scripts. A letter there is a whole syllable sign, such as "क्षि", which takes several characters.
 * So each different letter in a puzzle gets a single stand-in character, and every rule written for A to Z works unchanged.
 */
const SCRIPTS: Record<string, string> = {
  hi: "Devanagari", mr: "Devanagari", bn: "Bengali", gu: "Gujarati", kn: "Kannada", ml: "Malayalam", or: "Oriya", pa: "Gurmukhi", ta: "Tamil", te: "Telugu",
};
export const scriptOf = (language: string): string | undefined => SCRIPTS[language];

// Joining signs merge consonants into one letter. Tamil keeps them apart, so its sign isn't here.
const JOIN = "\u094d\u09cd\u0a4d\u0acd\u0b4d\u0c4d\u0ccd\u0d4d";
const DOT = "\u093c\u09bc\u0a3c\u0abc\u0b3c";
const LETTER = new RegExp(`\\p{L}(?:[${DOT}]?[${JOIN}]\\p{L})*\\p{M}*`, "gu");
export const lettersOf = (word: string): string[] => word.match(LETTER) ?? [];
/** One consistent spelling, without the invisible characters some keyboards add. */
export const tidyWord = (word: string) => word.normalize("NFC").replace(/[\u200b-\u200d\ufeff]/g, "").trim();
/** True when most of the text is written in the language's script. Names and numbers may stay as they are. */
export function writtenIn(text: string, language: string): boolean {
  const latin = text.match(/[a-z]/gi)?.length ?? 0;
  const script = scriptOf(language);
  const native = text.match(new RegExp(`\\p{Script=${script ?? "Latin"}}`, "gu"))?.length ?? 0;
  return script ? native > latin : latin > 0 && latin * 2 > (text.match(/\p{L}/gu)?.length ?? 0);
}

/** Stand-in character to the letter it shows. */
export type Alphabet = Record<string, string>;
const FIRST = 0xe000; // A range that Unicode leaves free for private use.
/** What a puzzle's words may be made of: A to Z, or stand-ins. */
export const LETTERS = "A-Z\\uE000-\\uE3FF";
export function alphabetOf(words: string[]) {
  const letters = [...new Set(words.flatMap(lettersOf))].sort();
  const standIn = new Map(letters.map((l, i) => [l, String.fromCharCode(FIRST + i)]));
  return { alphabet: Object.fromEntries([...standIn].map(([l, c]) => [c, l])) as Alphabet, encode: (word: string) => lettersOf(word).map((l) => standIn.get(l)!).join("") };
}
export const readWord = (word: string, alphabet?: Alphabet) => (alphabet ? [...word].map((c) => alphabet[c] ?? c).join("") : word);
export const onlyLetters = (alphabet: Alphabet, keep: Iterable<string>): Alphabet => Object.fromEntries([...new Set(keep)].sort().map((c) => [c, alphabet[c]]));
