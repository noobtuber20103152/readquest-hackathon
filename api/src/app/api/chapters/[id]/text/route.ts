import { route } from "@/lib/http";
import { documentIdOf } from "@/lib/paths";
import type { StoredChapter } from "@/lib/services/pipeline";
import { requireUnlocked } from "@/lib/services/progress";
import { files, readJson } from "@/lib/storage";

export const GET = route<{ id: string }>(async ({ params, caller }) => {
  const { chapter } = await requireUnlocked(caller.uid, params.id);
  const { text, language } = await readJson<StoredChapter>(files.chapter(caller.uid, documentIdOf(params.id), params.id));
  // PDFs break lines at the page edge; join them back into paragraphs.
  const paragraphs = text.split(/\n{2,}/).map((p) => p.replace(/\n/g, " ").trim()).filter(Boolean);
  return { title: chapter.title, language, paragraphs };
});
