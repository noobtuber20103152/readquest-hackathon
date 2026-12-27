/** Imitates a translation by spelling English out in another script. The scripts' Unicode blocks share one layout, so one table serves them all. */
const START: Record<string, number> = {
  Hindi: 0x900, Marathi: 0x900, Bengali: 0x980, Punjabi: 0xa00, Gujarati: 0xa80, Odia: 0xb00, Tamil: 0xb80, Telugu: 0xc00, Kannada: 0xc80, Malayalam: 0xd00,
};
// Only signs that every one of the scripts has.
const CONSONANTS: Record<string, string> = { b: "प", c: "च", d: "ट", f: "ण", g: "क", h: "ह", j: "ज", k: "क", l: "ल", m: "म", n: "न", p: "प", q: "क", r: "र", s: "स", t: "त", v: "म", w: "य", x: "स", y: "य", z: "ज" };
const VOWELS: Record<string, string> = { a: "ा", e: "े", i: "ि", o: "ु", u: "ी" };

export function spell(text: string, language: string): string {
  const shift = START[language] - 0x900;
  let previous = "";
  return [...text.toLowerCase()].map((c) => {
    const sign = CONSONANTS[c] ?? (VOWELS[c] ? (CONSONANTS[previous] ? VOWELS[c] : VOWELS[previous] ? "" : "अ") : c);
    previous = c;
    return /[\u0900-\u097f]/.test(sign) ? String.fromCharCode(sign.charCodeAt(0) + shift) : sign;
  }).join("");
}
export function inScript<T>(value: T, language: string): T {
  if (typeof value === "string") return spell(value, language) as T;
  if (Array.isArray(value)) return value.map((v) => inScript(v, language)) as T;
  return value && typeof value === "object" ? (Object.fromEntries(Object.entries(value).map(([k, v]) => [k, inScript(v, language)])) as T) : value;
}
