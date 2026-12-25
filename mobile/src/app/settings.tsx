import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Field, Notice, s, Screen, T } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { queryClient, useDashboard } from "@/lib/queries";

export default function Settings() {
  const { user, signOut, resetPassword } = useAuth();
  const saved = useDashboard().data?.profile.displayName ?? "";
  const [name, setName] = useState<string>();
  const value = name ?? saved;
  const save = useMutation({ mutationFn: () => api("PATCH", "/users/me", { displayName: value.trim() }), onSuccess: () => queryClient.invalidateQueries() });
  const reset = useMutation({ mutationFn: () => resetPassword(user!.email!) });
  const hasPassword = user?.providerData.some((p) => p.providerId === "password");
  return (
    <Screen back title="Settings">
      {save.error ? <Notice>{messageOf(save.error)}</Notice> : save.isSuccess ? <Notice good>Name saved.</Notice> : null}
      <Field label="Name" value={value} onChangeText={setName} maxLength={60} />
      <Button label="Save name" busy={save.isPending} disabled={!value.trim() || value.trim() === saved} onPress={() => save.mutate()} />
      <T kind="heading" style={s.section}>Account</T>
      <T style={{ marginBottom: 12 }}>Signed in as {user?.email}</T>
      {reset.isSuccess ? <Notice good>A reset link is on its way to your email.</Notice> : reset.error ? <Notice>The link couldn&apos;t be sent. Try again.</Notice> : null}
      {hasPassword ? <Button kind="plain" label="Change password" busy={reset.isPending} onPress={() => reset.mutate()} style={{ marginBottom: 10 }} /> : null}
      <Button kind="plain" label="Sign out" icon="logout" onPress={() => signOut()} />
    </Screen>
  );
}
