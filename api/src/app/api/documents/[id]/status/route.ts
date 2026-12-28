import { route } from "@/lib/http";
import { getDocument } from "@/lib/services/library";

export const maxDuration = 300;
export const GET = route<{ id: string }>(async ({ params, caller }) => {
  const { processingStatus, processingProgress, processingError, readyChapters, totalChapters, chaptersInProgress, currentChapterId } = await getDocument(caller.uid, params.id);
  return { processingStatus, processingProgress, processingError, readyChapters, totalChapters, chaptersInProgress, currentChapterId };
});
