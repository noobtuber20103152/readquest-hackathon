import { chapters, documents, user } from "../paths";
import { setBookLanguage } from "./translations";

/**
 * Saves the language a reader wants. The first choice also applies to the books they already have, unless one was given its own.
 * Later ones apply to new books only, because by then a book may have been given its own.
 */
export async function chooseLanguage(uid: string, language: string) {
  const before = (await user(uid).get()).data()?.language as string | null | undefined;
  await user(uid).update({ language });
  if (before) return;
  for (const d of (await documents(uid).get()).docs) {
    if (!d.data().language || d.data().readLanguage) continue;
    // A book whose games were already put in a language keeps it.
    if ((await chapters(uid, d.id).get()).docs.every((c) => !c.data().gameLanguage)) await setBookLanguage(uid, d.id, language);
  }
}
