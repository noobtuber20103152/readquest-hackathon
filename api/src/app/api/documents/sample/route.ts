import { route } from "@/lib/http";
import { addSampleBook } from "@/lib/services/sample";

/** Adds the sample book, for a reader who doesn't have it. */
export const POST = route(({ caller }) => addSampleBook(caller.uid));
