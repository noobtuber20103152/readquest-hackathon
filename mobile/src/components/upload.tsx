import { useMutation } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { View } from "react-native";
import { ApiFailure, messageOf, uploadDocument } from "@/lib/api";
import { queryClient } from "@/lib/queries";
import { Button, Notice } from "./ui";

const TYPES = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"];

export function UploadButton({ kind }: { kind?: "primary" | "plain" }) {
  const upload = useMutation({
    mutationFn: async () => {
      const picked = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true });
      if (picked.canceled) return null;
      const file = picked.assets[0];
      if (!file.size) throw new ApiFailure("empty", "That file is empty. Choose another one.");
      return uploadDocument({ uri: file.uri, name: file.name, size: file.size });
    },
    onSuccess(id) {
      if (!id) return;
      queryClient.invalidateQueries({ queryKey: ["library"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.push({ pathname: "/document/[id]", params: { id } });
    },
  });
  return (
    <View style={{ alignSelf: "stretch" }}>
      {upload.error ? <Notice>{messageOf(upload.error)}</Notice> : null}
      <Button kind={kind} icon="plus" label={upload.isPending ? "Adding your book" : "Add a book"} busy={upload.isPending} onPress={() => upload.mutate()} />
      <Button kind="plain" icon="camera" label="Use photos of pages" disabled={upload.isPending} onPress={() => router.push("/photos")} style={{ marginTop: 10 }} />
    </View>
  );
}
