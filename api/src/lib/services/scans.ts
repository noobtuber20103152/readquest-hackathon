import { Timestamp } from "firebase-admin/firestore";
import { reading } from "../ai/sarvam-reading";
import type { ReadPage } from "../ai/types";
import { finish, type ExtractedDocument } from "../docs/extract";
import { fromScan } from "../docs/scanned";
import { env } from "../env";
import { ApiError, ProcessingError } from "../errors";
import { spendDailyQuota } from "../http";
import { documentRef } from "../paths";

/** Saved on the document, so a new run picks up the same reading jobs. */
export interface Scan {
  pageCount: number;
  startedAt: Timestamp;
  parts: { jobId: string; firstPage: number }[];
}
const POLL_MS = 3000;
const GIVE_UP_MS = 15 * 60_000;

/** Sends a scanned PDF to be read, in parts small enough for the provider. */
export async function startScan(uid: string, documentId: string, pdf: Buffer, pageCount: number, doc: FirebaseFirestore.DocumentData): Promise<Scan> {
  const max = env().MAX_SCANNED_PAGES;
  if (pageCount > max) throw new ProcessingError("scan_too_long", `This is a scan with ${pageCount} pages. Scans can have up to ${max} pages, so split it into smaller files.`, false);
  // Trying again after a failure is part of the same upload.
  if (!doc.scanAttempt) {
    await spendDailyQuota(uid, "scannedPages", env().SCANNED_PAGES_PER_DAY, pageCount).catch((e) => {
      throw e instanceof ApiError ? new ProcessingError(e.code, `You can add ${env().SCANNED_PAGES_PER_DAY} scanned pages a day. Try again tomorrow.`) : e;
    });
  }
  const attempt = (doc.scanAttempt ?? 0) + 1;
  await documentRef(uid, documentId).update({ scanned: true, scanAttempt: attempt });
  const parts: Scan["parts"] = [];
  for (const { data, firstPage } of await split(pdf, pageCount, reading().maxPages)) {
    parts.push({ jobId: await reading().start(data, `${documentId}-${attempt}-${firstPage}`, doc.scanLanguage ?? undefined), firstPage });
  }
  const scan: Scan = { pageCount, startedAt: Timestamp.now(), parts };
  await documentRef(uid, documentId).update({ scan });
  return scan;
}

export async function split(pdf: Buffer, pageCount: number, size: number): Promise<{ data: Buffer; firstPage: number }[]> {
  if (pageCount <= size) return [{ data: pdf, firstPage: 1 }];
  const { PDFDocument } = await import("pdf-lib");
  try {
    const source = await PDFDocument.load(pdf);
    const parts = [];
    for (let from = 0; from < pageCount; from += size) {
      const part = await PDFDocument.create();
      const pages = await part.copyPages(source, Array.from({ length: Math.min(size, pageCount - from) }, (_, i) => from + i));
      pages.forEach((p) => part.addPage(p));
      parts.push({ data: Buffer.from(await part.save()), firstPage: from + 1 });
    }
    return parts;
  } catch {
    throw new ProcessingError("scan_unreadable", `This scan couldn't be split into parts. Save it as files of ${size} pages or fewer and add those.`, false);
  }
}

/** Waits for every part. `checkpoint` hands over to a new run when this one is out of time. */
export async function readScan(uid: string, documentId: string, scan: Scan, checkpoint: () => void, onProgress: (done: number) => Promise<unknown>): Promise<ExtractedDocument> {
  // The next try sends the pages again, because a finished job never changes.
  const fail = async (error: ProcessingError) => {
    await documentRef(uid, documentId).update({ scan: null });
    throw error;
  };
  const waiting = new Set(scan.parts.map((p) => p.jobId));
  while (waiting.size) {
    checkpoint();
    await new Promise((r) => setTimeout(r, POLL_MS));
    const before = waiting.size;
    for (const jobId of [...waiting]) {
      const s = await reading().status(jobId);
      if (s.state === "done") waiting.delete(jobId);
      if (s.state === "failed") {
        console.error(`Reading a scan failed: ${s.message.slice(0, 300)}`);
        await fail(new ProcessingError("scan_failed", s.retryable ? "The scanned pages couldn't be read. Try again." : "These scanned pages couldn't be read. Try a clearer scan or photo.", s.retryable));
      }
    }
    if (waiting.size && Date.now() - scan.startedAt.toMillis() > GIVE_UP_MS) await fail(new ProcessingError("scan_timeout", "Reading the scanned pages took too long. Try again."));
    if (waiting.size < before) await onProgress(1 - waiting.size / scan.parts.length);
  }
  const pages: ReadPage[] = [];
  for (const { jobId, firstPage } of scan.parts) pages.push(...(await reading().pages(jobId)).map((p) => ({ ...p, number: p.number + firstPage - 1 })));
  return finish(fromScan(pages, scan.pageCount));
}
