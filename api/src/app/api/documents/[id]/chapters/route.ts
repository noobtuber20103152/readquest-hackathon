import { route } from "@/lib/http";
import { chapterList } from "@/lib/services/progress";

export const GET = route<{ id: string }>(async ({ params, caller }) => ({ chapters: await chapterList(caller.uid, params.id) }));
