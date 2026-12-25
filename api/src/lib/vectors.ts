import { Index } from "@upstash/vector";
import { requireSetting } from "./env";
import { embeddings } from "./ai/embeddings";
import { ProcessingError } from "./errors";

export interface ChunkMetadata {
  [key: string]: unknown;
  userId: string;
  documentId: string;
  chapterId: string;
  chunkId: string;
  pageNumber: number;
  sectionTitle: string;
  language: string;
  text: string;
}
let index: Index<ChunkMetadata> | undefined;
const store = () =>
  (index ??= new Index<ChunkMetadata>({ url: requireSetting("UPSTASH_VECTOR_REST_URL"), token: requireSetting("UPSTASH_VECTOR_REST_TOKEN") }));

export async function upsertChunks(chunks: ChunkMetadata[]) {
  const provider = embeddings();
  for (let i = 0; i < chunks.length; i += 50) {
    const batch = chunks.slice(i, i + 50);
    try {
      // chunkId is stable, so a retried job overwrites its vectors instead of duplicating them.
      if (provider) {
        const vectors = await provider.generateEmbeddings(batch.map((c) => c.text));
        await store().upsert(batch.map((c, j) => ({ id: c.chunkId, vector: vectors[j], metadata: c })));
      } else {
        await store().upsert(batch.map((c) => ({ id: c.chunkId, data: c.text, metadata: c })));
      }
    } catch (e) {
      if (e instanceof ProcessingError) throw e;
      console.error("Upstash upsert failed:", e instanceof Error ? e.message.slice(0, 200) : "unknown");
      throw new ProcessingError("vector_store_failed", "The search index could not be updated.");
    }
  }
}

/** `userId` must come from a verified token. It is applied as a filter and checked again on the results. */
export async function searchChunks(userId: string, query: string, options: { topK?: number; documentId?: string; chapterId?: string } = {}) {
  const quote = (v: string) => `'${v.replace(/[^A-Za-z0-9_\-:.@]/g, "")}'`;
  const filter = [
    `userId = ${quote(userId)}`,
    options.documentId && `documentId = ${quote(options.documentId)}`,
    options.chapterId && `chapterId = ${quote(options.chapterId)}`,
  ].filter(Boolean).join(" AND ");
  const common = { topK: options.topK ?? 5, filter, includeMetadata: true };
  const provider = embeddings();
  const results = provider
    ? await store().query({ ...common, vector: (await provider.generateEmbeddings([query]))[0] })
    : await store().query({ ...common, data: query });
  return results.flatMap((r) => (r.metadata?.userId === userId ? [{ score: r.score, ...r.metadata }] : []));
}

export async function deleteDocumentVectors(documentId: string) {
  await store().delete({ prefix: `${documentId}-` });
}
