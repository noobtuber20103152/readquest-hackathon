import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Linking, Switch, View } from "react-native";
import { Choice } from "@/components/games/stage";
import { LanguageList, LanguageSheet } from "@/components/language-list";
import { Button, Field, Notice, s, Screen, T } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LANGUAGES, t } from "@/lib/i18n";
import { askPermission, canNotify, forgetDevice, hasPermission, planReminders, syncDevice } from "@/lib/notifications";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { queryClient, useDashboard } from "@/lib/queries";
import { color } from "@/lib/theme";

export default function Settings() {
  const { user, signOut, resetPassword } = useAuth();
  const prefs = usePrefs();
  const profile = useDashboard().data?.profile;
  const saved = profile?.displayName ?? "";
  const [name, setName] = useState<string>();
  const [choosing, setChoosing] = useState(false);
  const value = name ?? saved;
  const save = useMutation({ mutationFn: () => api("PATCH", "/users/me", { displayName: value.trim() }), onSuccess: () => queryClient.invalidateQueries() });
  const reset = useMutation({ mutationFn: () => resetPassword(user!.email!) });
  const hasPassword = user?.providerData.some((p) => p.providerId === "password");
  return (
    <Screen back title="Settings">
      <T kind="heading" style={{ marginBottom: 6 }}>{t("Language")}</T>
      <T kind="small" style={{ marginBottom: 10 }}>{t("Used for the app's buttons and for books you add from now on. To change a book you already have, use the language button on its chapters.")}</T>
      <Button kind="plain" icon="translate" label={LANGUAGES.find((l) => l.code === prefs.language)?.nativeName ?? "English"} onPress={() => setChoosing(true)} />

      <T kind="heading" style={s.section}>{t("Look and sound")}</T>
      <Choice label="Theme" value={prefs.theme} onChange={(theme) => setPrefs({ theme })}
        options={[{ value: "light", label: "Light", icon: "white-balance-sunny" }, { value: "dark", label: "Dark", icon: "weather-night" }, { value: "phone", label: "Same as phone", icon: "cellphone" }]} />
      <Row label={t("Sounds when you win")} on={prefs.sounds} onChange={(sounds) => setPrefs({ sounds })} />

      {canNotify ? <Notifications streak={profile?.streak ?? 0} activeToday={!!profile?.activeToday} /> : null}

      <T kind="heading" style={s.section}>{t("Account")}</T>
      {save.error ? <Notice>{messageOf(save.error)}</Notice> : save.isSuccess ? <Notice good>{t("Name saved.")}</Notice> : null}
      <Field label="Name" value={value} onChangeText={setName} maxLength={60} />
      <Button label="Save name" busy={save.isPending} disabled={!value.trim() || value.trim() === saved} onPress={() => save.mutate()} />
      <T style={{ marginTop: 20, marginBottom: 12 }}>{t("Signed in as {email}", { email: user?.email ?? "" })}</T>
      {reset.isSuccess ? <Notice good>{t("A reset link is on its way to your email.")}</Notice> : reset.error ? <Notice>{t("The link couldn't be sent. Try again.")}</Notice> : null}
      {hasPassword ? <Button kind="plain" label="Change password" busy={reset.isPending} onPress={() => reset.mutate()} style={{ marginBottom: 10 }} /> : null}
      <Button kind="plain" label="Log out" icon="logout" onPress={() => signOut()} />
      <LanguageSheet visible={choosing} onClose={() => setChoosing(false)}>
        <LanguageList languages={LANGUAGES} selected={prefs.language ?? "en"} onChoose={(language) => {
          setChoosing(false);
          api("PATCH", "/users/me", { language }).catch(() => {}); // Home sends it again if this one is lost.
          setPrefs({ language });
        }} />
      </LanguageSheet>
    </Screen>
  );
}

function Notifications({ streak, activeToday }: { streak: number; activeToday: boolean }) {
  const { bookReady, reminder } = usePrefs();
  const [allowed, setAllowed] = useState<boolean>();
  useEffect(() => {
    hasPermission().then(setAllowed);
  }, []);
  const change = async (what: { bookReady?: boolean; reminder?: boolean }) => {
    const on = Object.values(what)[0];
    if (on && !allowed) {
      const yes = await askPermission();
      setAllowed(yes);
      // After a "no", the phone only lets its own settings turn them on.
      if (!yes) return void Linking.openSettings().catch(() => {});
      // Allowing them for one kind doesn't switch the other one on.
      setPrefs({ bookReady: !!what.bookReady, reminder: !!what.reminder });
    } else setPrefs(what);
    if (what.bookReady === false) await forgetDevice();
    else await syncDevice();
    await planReminders({ streak, activeToday });
  };
  return (
    <>
      <T kind="heading" style={s.section}>{t("Notifications")}</T>
      <Row label={t("When a book is ready")} on={!!allowed && bookReady} onChange={(v) => change({ bookReady: v })} />
      <Row label={t("One evening reminder, on days you haven't read or played")} on={!!allowed && reminder} onChange={(v) => change({ reminder: v })} />
    </>
  );
}
const Row = ({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56, borderBottomWidth: 1, borderBottomColor: color.line }}>
    <T style={{ flex: 1 }}>{label}</T>
    <Switch accessibilityLabel={label} value={on} onValueChange={onChange} trackColor={{ true: color.leaf, false: color.line }} thumbColor="#FFFFFF" />
  </View>
);
