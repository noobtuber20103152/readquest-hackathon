import bn from "../lang/bn.json";
import gu from "../lang/gu.json";
import hi from "../lang/hi.json";
import kn from "../lang/kn.json";
import ml from "../lang/ml.json";
import mr from "../lang/mr.json";
import or from "../lang/or.json";
import pa from "../lang/pa.json";
import ta from "../lang/ta.json";
import te from "../lang/te.json";

/** The languages the app, and Sarvam, can use. */
export const LANGUAGES = [
  { code: "en", name: "English", nativeName: "English" }, { code: "hi", name: "Hindi", nativeName: "हिन्दी" }, { code: "bn", name: "Bengali", nativeName: "বাংলা" },
  { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી" }, { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ" }, { code: "ml", name: "Malayalam", nativeName: "മലയാളം" },
  { code: "mr", name: "Marathi", nativeName: "मराठी" }, { code: "or", name: "Odia", nativeName: "ଓଡ଼ିଆ" }, { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்" }, { code: "te", name: "Telugu", nativeName: "తెలుగు" },
];
const WORDS: Record<string, Record<string, string>> = { bn, gu, hi, kn, ml, mr, or, pa, ta, te };
let words: Record<string, string> = {};
let current = "en";
export function applyLanguage(code: string) {
  current = code;
  words = WORDS[code] ?? {};
}
export const appLanguage = () => current;

/**
 * The app's own words in the reader's language. The English sentence is the key, so anything not translated yet still reads well.
 * `{name}` in the sentence is filled from `values`. Never pass a book's text through here.
 */
export function t(english: string, values?: Record<string, string | number>): string {
  const text = words[english] ?? english;
  return values ? text.replace(/\{(\w+)\}/g, (all, key: string) => String(values[key] ?? all)) : text;
}
/** One sentence for a single thing and another for several. `{n}` is the number in both. */
export const tn = (n: number, one: string, many: string, values?: Record<string, string | number>) => t(n === 1 ? one : many, { n, ...values });
