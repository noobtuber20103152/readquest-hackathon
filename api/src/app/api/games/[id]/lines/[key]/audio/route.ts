import { audioResponse, route } from "@/lib/http";
import { readLineAudio } from "@/lib/services/lines";

/** Relays a spoken line when storage can't sign URLs. */
export const GET = route<{ id: string; key: string }>(async ({ req, params, caller }) =>
  audioResponse(req, await readLineAudio(caller.uid, params.id, req.nextUrl.searchParams.get("session") ?? "", params.key)));
