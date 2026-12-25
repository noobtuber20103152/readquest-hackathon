import { route } from "@/lib/http";
import { requestAudiobook } from "@/lib/services/audiobooks";

export const maxDuration = 300;
export const POST = route<{ id: string }>(({ params, caller }) => requestAudiobook(caller, params.id));
