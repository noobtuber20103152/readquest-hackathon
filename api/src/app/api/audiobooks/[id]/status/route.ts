import { route } from "@/lib/http";
import { audiobookStatus } from "@/lib/services/audiobooks";

export const maxDuration = 300;
export const GET = route<{ id: string }>(({ params, caller }) => audiobookStatus(caller.uid, params.id));
