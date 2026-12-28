import { router } from "expo-router";
import { Badges, Level } from "@/components/level";
import { Button, IconButton, Pending, s, Screen, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { useAnalytics } from "@/lib/queries";

export default function Profile() {
  const { data, error, refetch } = useAnalytics();
  const { signOut } = useAuth();
  return (
    <Screen refresh={refetch} right={<IconButton name="cog" label="Settings" onPress={() => router.push("/settings")} />}>
      {!data ? <Pending error={error} retry={refetch} /> : (
        <>
          <T kind="title">{data.profile.displayName}</T>
          <T style={{ marginBottom: 18 }}>{data.profile.email}</T>
          <Level profile={data.profile} />
          <Button kind="plain" icon="chart-bar" label="See your statistics" onPress={() => router.push("/stats")} style={{ marginTop: 20 }} />
          <T kind="heading" style={s.section}>{t("Achievements")}</T>
          <Badges items={data.achievements.map((a) => ({ ...a, unlockedAt: a.unlockedAt ?? null }))} />
        </>
      )}
      <Button kind="plain" icon="logout" label="Log out" onPress={() => signOut()} style={{ marginTop: 28 }} />
    </Screen>
  );
}
