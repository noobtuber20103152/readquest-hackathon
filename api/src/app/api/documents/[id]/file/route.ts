import { env } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import { route } from "@/lib/http";
import { receiveFile } from "@/lib/services/library";

export const PUT = route<{ id: string }>(async ({ req, params, caller }) => {
  if (Number(req.headers.get("content-length")) > env().MAX_UPLOAD_MB * 1024 * 1024) throw new ApiError(413, "too_large", "That file is too large.");
  return receiveFile(caller.uid, params.id, Buffer.from(await req.arrayBuffer()));
});
