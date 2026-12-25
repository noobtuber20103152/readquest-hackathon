import { route } from "@/lib/http";
import { getDocument } from "@/lib/services/library";
import { chapterList } from "@/lib/services/progress";

/** Everything the adventure map needs. */
export const GET = route<{ id: string }>(async ({ params, caller }) => {
  const [document, chapters] = await Promise.all([getDocument(caller.uid, params.id), chapterList(caller.uid, params.id)]);
  return { document, chapters };
});
