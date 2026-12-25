import { env, requireSetting } from "../env";
import { ProcessingError } from "../errors";
import { getJson, post } from "./fetch";
import type { ReadingProvider, ReadingStatus, ReadPage } from "./types";

export const READING_LANGUAGES = ["en", "hi", "bn", "gu", "kn", "ml", "mr", "or", "pa", "ta", "te"] as const;

interface Status {
  status: string;
  error?: { message?: string; retryable?: boolean };
  documents?: { error?: { message?: string; retryable?: boolean } }[];
}
interface Results {
  documents?: { pages?: { page_num?: number; blocks?: { text?: string; layout_tag?: string; reading_order?: number }[] }[] }[];
}

// https://docs.sarvam.ai/api/api-guides-tutorials/document-intelligence/how-to/parse
class SarvamReading implements ReadingProvider {
  readonly maxPages = 20;
  private url = `${env().SARVAM_BASE_URL}/doc-ai/v1/job`;
  private headers = { "api-subscription-key": requireSetting("SARVAM_API_KEY") };

  async start(pdf: Buffer, key: string, language?: string) {
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), "pages.pdf");
    form.set("output_format", "json");
    form.set("auto_orient", "true"); // Phone photos are often sideways.
    // Without a language, Sarvam uses its reader for all Indian languages.
    if (language) form.set("language", language === "or" ? "od-IN" : `${language}-IN`);
    const { job_id } = await post<{ job_id?: string }>("Sarvam", `${this.url}/parse`, { ...this.headers, "Idempotency-Key": key }, form);
    if (!job_id) throw new ProcessingError("scan_failed", "Sarvam didn't accept the scanned pages. Try again.");
    return job_id;
  }
  async status(jobId: string): Promise<ReadingStatus> {
    const s = await getJson<Status>("Sarvam", `${this.url}/${encodeURIComponent(jobId)}/status`, this.headers, { timeoutMs: 20_000 });
    if (s.status === "completed" || s.status === "partially_completed") return { state: "done" };
    if (s.status !== "failed" && s.status !== "rejected") return { state: "working" };
    const error = s.error ?? s.documents?.find((d) => d.error)?.error;
    return { state: "failed", message: error?.message ?? s.status, retryable: error?.retryable ?? true };
  }
  async pages(jobId: string): Promise<ReadPage[]> {
    const res = await getJson<Results>("Sarvam", `${this.url}/${encodeURIComponent(jobId)}/results`, this.headers);
    return (res.documents ?? []).flatMap((d) => d.pages ?? []).map((p, i) => ({
      number: p.page_num ?? i + 1,
      blocks: [...(p.blocks ?? [])].sort((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0)).map((b) => ({ kind: (b.layout_tag ?? "").toLowerCase().replace(/[\s_]+/g, "-"), text: b.text ?? "" })),
    }));
  }
}
let provider: ReadingProvider | undefined;
export const reading = (): ReadingProvider => (provider ??= new SarvamReading());
