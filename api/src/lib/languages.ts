/** Every language a chapter can be heard in: all the ones Sarvam's voices speak. Codes match `detectLanguage`. */
export const LANGUAGES = [
  { code: "en", name: "English", nativeName: "English" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা" },
  { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી" },
  { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ" },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം" },
  { code: "mr", name: "Marathi", nativeName: "मराठी" },
  { code: "or", name: "Odia", nativeName: "ଓଡ଼ିଆ" },
  { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు" },
] as const;

/** Sarvam's name for a language. It writes Odia as "od", unlike the usual "or". */
export const sarvamCode = (language: string) => (LANGUAGES.some((l) => l.code === language) ? `${language === "or" ? "od" : language}-IN` : undefined);

export const isLanguage = (code: string) => LANGUAGES.some((l) => l.code === code);
/** What to show a book in, when it isn't already in the language the reader prefers. */
export const preferredFor = (wanted: unknown, original: string) => (typeof wanted === "string" && isLanguage(wanted) && wanted !== original ? wanted : null);
