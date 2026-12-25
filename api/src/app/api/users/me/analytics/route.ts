import { route } from "@/lib/http";
import { analytics } from "@/lib/services/dashboard";

export const GET = route(({ caller }) => analytics(caller));
