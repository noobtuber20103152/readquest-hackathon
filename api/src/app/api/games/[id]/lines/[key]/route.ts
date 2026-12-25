import { route } from "@/lib/http";
import { lineUrl } from "@/lib/services/lines";

export const maxDuration = 60;
/** Where to play one spoken line of an audio game. The first request for a line records it. */
export const GET = route<{ id: string; key: string }>(async ({ req, params, caller }) =>
  lineUrl(caller.uid, params.id, req.nextUrl.searchParams.get("session") ?? "", params.key));
