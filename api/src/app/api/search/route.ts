import { ApiError } from "@/lib/errors";
import { route } from "@/lib/http";
import { searchChunks } from "@/lib/vectors";

/** Semantic search across the caller's own library. */
export const GET = route(async ({ req, caller }) => {
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 200) throw new ApiError(400, "invalid_request", "Search for 2 to 200 characters.");
  const found = await searchChunks(caller.uid, q, { topK: 8 });
  return { results: found.map((r) => ({ documentId: r.documentId, chapterId: r.chapterId, chapterTitle: r.sectionTitle, excerpt: r.text.slice(0, 240), score: r.score })) };
});
