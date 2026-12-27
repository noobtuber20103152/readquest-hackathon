import { release } from "@/lib/release";

/** A download address that never changes, whichever build it leads to. */
export function GET(req: Request) {
  return new Response(null, { status: 307, headers: { Location: release?.url ?? new URL("/#install", req.url).href, "Cache-Control": "no-store" } });
}
