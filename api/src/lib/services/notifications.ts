import { FieldValue } from "firebase-admin/firestore";
import { user } from "../paths";

const EXPO = "https://exp.host/--/api/v2/push/send";
/** A reader's newest devices. */
const MAX_DEVICES = 5;
export const PUSH_TOKEN = /^(Expo|Exponent)PushToken\[[\w-]{10,80}\]$/;

export async function registerDevice(uid: string, token: string) {
  const ref = user(uid);
  await ref.firestore.runTransaction(async (tx) => {
    const held = ((await tx.get(ref)).data()?.pushTokens ?? []) as string[];
    tx.update(ref, { pushTokens: [...held.filter((t) => t !== token), token].slice(-MAX_DEVICES) });
  });
  return { ok: true };
}
export async function forgetDevice(uid: string, token: string) {
  await user(uid).update({ pushTokens: FieldValue.arrayRemove(token) });
  return { ok: true };
}

/** Sends to the reader's phones through Expo. A message that can't be sent never gets in the way of the work it is about. */
export async function notify(uid: string, message: { title: string; body: string; documentId: string }) {
  try {
    const tokens = ((await user(uid).get()).data()?.pushTokens ?? []) as string[];
    if (!tokens.length) return;
    const res = await fetch(EXPO, {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify(tokens.map((to) => ({ to, title: message.title, body: message.body, sound: "default", channelId: "books", data: { documentId: message.documentId } }))),
    });
    if (!res.ok) throw new Error(`Expo answered ${res.status}`);
    const { data } = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
    // The app was removed from these phones.
    const gone = tokens.filter((_, i) => data?.[i]?.details?.error === "DeviceNotRegistered");
    if (gone.length) await user(uid).update({ pushTokens: FieldValue.arrayRemove(...gone) });
  } catch (e) {
    console.error("Notification not sent:", e instanceof Error ? e.message.slice(0, 200) : "unknown");
  }
}
