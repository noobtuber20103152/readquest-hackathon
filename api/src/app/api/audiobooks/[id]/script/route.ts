import { route } from "@/lib/http";
import { audiobookScript } from "@/lib/services/audiobooks";

/** The text being read aloud, and roughly when each paragraph starts. */
export const GET = route<{ id: string }>(({ params, caller }) => audiobookScript(caller.uid, params.id));
