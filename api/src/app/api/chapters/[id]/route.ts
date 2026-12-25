import { route } from "@/lib/http";
import { chapterDetail } from "@/lib/services/progress";

export const GET = route<{ id: string }>(({ params, caller }) => chapterDetail(caller.uid, params.id));
