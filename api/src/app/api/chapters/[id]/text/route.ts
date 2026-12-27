import { route } from "@/lib/http";
import { chapterText } from "@/lib/services/reading";

export const maxDuration = 300;
export const GET = route<{ id: string }>(({ params, caller }) => chapterText(caller.uid, params.id));
