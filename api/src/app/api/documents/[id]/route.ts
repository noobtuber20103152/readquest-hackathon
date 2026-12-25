import { route } from "@/lib/http";
import { deleteDocument, getDocument } from "@/lib/services/library";

type P = { id: string };
export const maxDuration = 300;
export const GET = route<P>(({ params, caller }) => getDocument(caller.uid, params.id));
export const DELETE = route<P>(({ params, caller }) => deleteDocument(caller.uid, params.id));
