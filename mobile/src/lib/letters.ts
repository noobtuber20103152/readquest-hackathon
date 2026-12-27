/** Puzzles in Indian scripts send one stand-in character for each letter, because a letter there can be several characters long. */
export type Alphabet = Record<string, string> | undefined;
export const showWord = (word: string, alphabet: Alphabet) => (alphabet ? [...word].map((c) => alphabet[c] ?? c).join("") : word);
/** Wide letters such as "ক্ষ্মী" shrink to fit their square. */
export const fit = (letter: string) => (letter.length > 3 ? 0.66 : letter.length > 1 ? 0.82 : 1);
