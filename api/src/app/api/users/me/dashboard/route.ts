import { route } from "@/lib/http";
import { dashboard } from "@/lib/services/dashboard";

export const GET = route(({ caller }) => dashboard(caller));
