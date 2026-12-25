import { router } from "expo-router";
import { View } from "react-native";
import { QuestList } from "@/components/quest-list";
import { Bar, Button, Empty, Pending, Screen, T } from "@/components/ui";
import { useDashboard } from "@/lib/queries";
import { color } from "@/lib/theme";

export default function Quest() {
  const { data, error, refetch } = useDashboard();
  if (!data) return <Screen><Pending error={error} retry={refetch} /></Screen>;
  const { tasks } = data.dailyQuest;
  const done = tasks.filter((t) => t.done).length;
  return (
    <Screen title="Daily quest" refresh={refetch}>
      {!tasks.length ? (
        <Empty icon="flag-variant" title="No quest today" action={<Button label="Go to my library" onPress={() => router.navigate("/library")} />}>Once a book is ready, three games are picked for you each day.</Empty>
      ) : (
        <>
          <T style={{ marginBottom: 14 }}>{done === tasks.length ? "All done for today. Come back tomorrow for three more." : "Win these games today to keep your streak and your memory fresh."}</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 20 }}>
            <View style={{ flex: 1 }}><Bar label="Quest progress" value={(done / tasks.length) * 100} tint={color.leaf} /></View>
            <T kind="strong">{done} of {tasks.length}</T>
          </View>
          <QuestList tasks={tasks} />
          {data.profile.streak ? <T style={{ marginTop: 24 }}>{data.profile.activeToday ? `You're on a ${data.profile.streak}-day streak.` : `Play or read today to turn your ${data.profile.streak}-day streak into ${data.profile.streak + 1}.`}</T> : null}
        </>
      )}
    </Screen>
  );
}
