import { env, requireSetting } from "../env";
import { postJson } from "./fetch";
import type { EmbeddingProvider } from "./types";

class OpenAICompatibleEmbeddings implements EmbeddingProvider {
  async generateEmbeddings(texts: string[]) {
    const res = await postJson<{ data: { index: number; embedding: number[] }[] }>(
      "The embedding provider",
      `${requireSetting("EMBEDDING_BASE_URL").replace(/\/$/, "")}/embeddings`,
      { Authorization: `Bearer ${requireSetting("EMBEDDING_API_KEY")}` },
      { model: requireSetting("EMBEDDING_MODEL"), input: texts },
    );
    return res.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
  }
}
/** Null means the Upstash index embeds text itself (an index created with a hosted model). */
export const embeddings = (): EmbeddingProvider | null => (env().EMBEDDING_MODEL ? new OpenAICompatibleEmbeddings() : null);
