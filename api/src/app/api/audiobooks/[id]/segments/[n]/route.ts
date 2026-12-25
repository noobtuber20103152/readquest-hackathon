import { notFound } from "@/lib/errors";
import { audioResponse, route } from "@/lib/http";
import { audiobookRef } from "@/lib/paths";
import { files, storage } from "@/lib/storage";

/** Relays audio when Storage can't sign URLs. */
export const GET = route<{ id: string; n: string }>(async ({ req, params, caller }) => {
  const book = (await audiobookRef(caller.uid, params.id).get()).data();
  const n = Number(params.n);
  if (!book || !Number.isInteger(n) || !book.segments[n]) throw notFound("That audio");
  return audioResponse(req, await storage().read(files.audio(caller.uid, book.documentId, params.id, n)));
});
