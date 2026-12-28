import { useState } from "react";
import { LANGUAGES, t } from "@/lib/i18n";
import { setPrefs } from "@/lib/prefs";
import { LanguageList } from "./language-list";
import { Button, Screen } from "./ui";

const phoneLanguage = () => {
  const code = Intl.DateTimeFormat().resolvedOptions().locale.split("-")[0];
  return LANGUAGES.find((l) => l.code === code)?.code ?? "en";
};
/** The first thing a reader sees. One answer covers the buttons, the text, the audio and the games. */
export function ChooseLanguage() {
  const [code, setCode] = useState(phoneLanguage);
  const { nativeName } = LANGUAGES.find((l) => l.code === code)!;
  return (
    <Screen edges={["top", "bottom"]}>
      <LanguageList languages={LANGUAGES} selected={code} onChoose={setCode}
        about={t("Your books, their audio, the games and the app's buttons will use it. You can change it later for each book.")} />
      <Button label={`Continue in ${nativeName}`} onPress={() => setPrefs({ language: code })} style={{ marginTop: 12 }} />
    </Screen>
  );
}
