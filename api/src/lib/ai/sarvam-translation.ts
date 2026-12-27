import { env, requireSetting } from "../env";
import { ProcessingError } from "../errors";
import { sarvamCode } from "../languages";
import { postJson } from "./fetch";
import type { TranslationProvider } from "./types";

// https://docs.sarvam.ai/api-reference/text/translate-text
const MODEL = "sarvam-translate:v1";

class SarvamTranslation implements TranslationProvider {
  readonly maxChars = 1900; // This model accepts 2,000.
  async translate(text: string, from: string, to: string) {
    const res = await postJson<{ translated_text?: string }>(
      "Sarvam",
      `${env().SARVAM_BASE_URL}/translate`,
      { "api-subscription-key": requireSetting("SARVAM_API_KEY") },
      { input: text, source_language_code: sarvamCode(from), target_language_code: sarvamCode(to), model: MODEL },
    );
    const translated = res.translated_text?.trim();
    if (!translated) throw new ProcessingError("translation_failed", "Sarvam returned no translation. Try again.");
    return translated;
  }
}
let provider: TranslationProvider | undefined;
export const translation = (): TranslationProvider => (provider ??= new SarvamTranslation());
