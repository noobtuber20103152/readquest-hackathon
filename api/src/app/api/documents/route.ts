import { route } from "@/lib/http";
import { listDocuments } from "@/lib/services/library";

export const GET = route(async ({ req, caller }) => {
  const q = req.nextUrl.searchParams;
  const limit = Math.min(50, Math.max(1, Number(q.get("limit")) || 20));
  return listDocuments(caller.uid, limit, q.get("cursor") ?? undefined);
});
