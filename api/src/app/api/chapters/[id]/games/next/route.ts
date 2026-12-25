import { route } from "@/lib/http";
import { nextScheduledGame } from "@/lib/services/play";

export const GET = route<{ id: string }>(({ params, caller }) => nextScheduledGame(caller.uid, params.id));
