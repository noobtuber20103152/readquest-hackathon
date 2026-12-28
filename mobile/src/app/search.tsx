import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable } from "react-native";
import { Field, Pending, Screen, T } from "@/components/ui";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";
import { color } from "@/lib/theme";

interface Hit { documentId: string; chapterId: string; chapterTitle: string; excerpt: string }
export default function Search() {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const { data, error, isFetching, refetch } = useQuery({ queryKey: ["search", q], enabled: q.length > 1, queryFn: () => api<{ results: Hit[] }>("GET", `/search?q=${encodeURIComponent(q)}`) });
  return (
    <Screen back title="Search your books">
      <Field label="What are you looking for?" placeholder="An idea, a name or a question" value={text} onChangeText={setText} returnKeyType="search" maxLength={200} onSubmitEditing={() => setQ(text.trim())} autoFocus />
      {isFetching || error ? <Pending error={error} retry={refetch} /> : data && !data.results.length ? <T>{t("Nothing matched. Try describing it another way.")}</T> : null}
      {!isFetching && data?.results.map((r, i) => (
        <Pressable key={i} accessibilityRole="button" onPress={() => router.push({ pathname: "/read/[id]", params: { id: r.chapterId, passage: r.excerpt } })} style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: color.line }}>
          <T kind="strong">{r.chapterTitle}</T>
          <T kind="small" numberOfLines={3}>{r.excerpt}</T>
        </Pressable>
      ))}
    </Screen>
  );
}
