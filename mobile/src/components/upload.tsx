import { useMutation } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { api, ApiFailure, messageOf, uploadDocument } from "@/lib/api";
import { t, tn } from "@/lib/i18n";
import { queryClient } from "@/lib/queries";
import { Button, Notice } from "./ui";

const TYPES = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"];
const MAX_BOOKS = 10;

export function UploadButton({ kind }: { kind?: "primary" | "plain" }) {
  const [step, setStep] = useState<{ book: number; of: number } | null>(null);
  const upload = useMutation({
    mutationFn: async () => {
      const picked = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true, multiple: true });
      const added: string[] = [];
      const problems: string[] = [];
      const files = picked.assets ?? [];
      if (files.length > MAX_BOOKS) throw new ApiFailure("too_many", t("Choose up to {n} books at a time.", { n: MAX_BOOKS }));
      // One after another, so a slow connection isn't shared between them. One bad file doesn't stop the rest.
      for (const [i, file] of files.entries()) {
        setStep({ book: i + 1, of: files.length });
        try {
          if (!file.size) throw new ApiFailure("empty", "That file is empty. Choose another one.");
          added.push(await uploadDocument({ uri: file.uri, name: file.name, size: file.size }));
          queryClient.invalidateQueries({ queryKey: ["library"] });
        } catch (e) {
          problems.push(files.length === 1 ? messageOf(e) : `${file.name}: ${messageOf(e)}`);
        }
      }
      return { added, problems };
    },
    onSuccess({ added, problems }) {
      if (!added.length) return;
      queryClient.invalidateQueries({ queryKey: ["library"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      // With a problem to read, stay here so it can be seen.
      if (problems.length) return;
      if (added.length === 1) router.push({ pathname: "/document/[id]", params: { id: added[0] } });
      else router.navigate("/library");
    },
    onSettled: () => setStep(null),
  });
  const { added = [], problems = [] } = upload.data ?? {};
  const label = !upload.isPending ? "Add books" : step && step.of > 1 ? t("Adding book {n} of {of}", { n: step.book, of: step.of }) : "Adding your book";
  return (
    <View style={{ alignSelf: "stretch" }}>
      {upload.error ? <Notice>{messageOf(upload.error)}</Notice> : null}
      {!upload.isPending && problems.length && added.length ? <Notice good>{tn(added.length, "1 book was added to your library.", "{n} books were added to your library.")}</Notice> : null}
      {!upload.isPending ? problems.map((p) => <Notice key={p}>{p}</Notice>) : null}
      <Button kind={kind} icon="plus" label={label} busy={upload.isPending} onPress={() => upload.mutate()} />
      <Button kind="plain" icon="camera" label="Use photos of pages" disabled={upload.isPending} onPress={() => router.push("/photos")} style={{ marginTop: 10 }} />
    </View>
  );
}

/** For readers who joined before the sample book existed, or removed it. */
export function SampleButton() {
  const add = useMutation({
    mutationFn: () => api<{ documentId: string }>("POST", "/documents/sample"),
    onSuccess({ documentId }) {
      queryClient.invalidateQueries({ queryKey: ["library"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.push({ pathname: "/document/[id]", params: { id: documentId } });
    },
  });
  return (
    <>
      {add.error ? <Notice>{messageOf(add.error)}</Notice> : null}
      <Button kind="quiet" icon="book-open-page-variant" label="Try a sample book" busy={add.isPending} onPress={() => add.mutate()} style={{ marginTop: 6 }} />
    </>
  );
}
