import { route } from "@/lib/http";
import { startRevision } from "@/lib/services/revision";

/** Starts a short round on the ideas the reader keeps missing. */
export const POST = route(({ caller }) => startRevision(caller.uid));
