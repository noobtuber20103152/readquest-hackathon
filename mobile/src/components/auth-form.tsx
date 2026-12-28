import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import { authMessage, googleAvailable, useAuth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { Button, Notice, Screen, T } from "./ui";

export function AuthForm({ title, intro, submit, canSubmit, onSubmit, children, footer, google = true }: {
  title: string; intro?: string; submit: string; canSubmit: boolean; onSubmit: () => Promise<string | void>; children: ReactNode; footer?: ReactNode; google?: boolean;
}) {
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState<"form" | "google" | null>(null);
  const [notice, setNotice] = useState<{ text: string; good: boolean } | null>(null);
  const run = async (kind: "form" | "google", action: () => Promise<unknown>) => {
    setBusy(kind);
    setNotice(null);
    try {
      const message = await action();
      if (typeof message === "string") setNotice({ text: message, good: true });
    } catch (e) {
      setNotice({ text: authMessage(e), good: false });
    } finally {
      setBusy(null);
    }
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen title={title} back>
        {intro ? <T style={{ marginBottom: 20 }}>{t(intro)}</T> : null}
        {notice ? <Notice good={notice.good}>{notice.text}</Notice> : null}
        {children}
        <Button label={submit} busy={busy === "form"} disabled={!canSubmit || !!busy} onPress={() => run("form", onSubmit)} style={{ marginTop: 8 }} />
        {google && googleAvailable ? <Button kind="plain" icon="google" label="Continue with Google" busy={busy === "google"} disabled={!!busy} onPress={() => run("google", signInWithGoogle)} style={{ marginTop: 12 }} /> : null}
        {footer}
      </Screen>
    </KeyboardAvoidingView>
  );
}
