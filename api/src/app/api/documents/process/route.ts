import { z } from "zod";
import { body, route } from "@/lib/http";
import { processDocument } from "@/lib/services/library";

export const maxDuration = 300;
export const POST = route(async ({ req, caller }) => processDocument(caller.uid, (await body(req, z.object({ documentId: z.string() }))).documentId));
