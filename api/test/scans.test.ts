import { PDFDocument } from "pdf-lib";
import { afterAll, beforeAll, expect, it } from "vitest";
import { bookText } from "./support/book";
import { emulatorToken, startStack } from "./support/stack";

const api = 3421;
let stack: Awaited<ReturnType<typeof startStack>>;
beforeAll(async () => {
  // Very short runs, so waiting for the scan is handed from one run to the next as on Vercel.
  stack = await startStack({ api, firestore: 3422, providers: 3423, env: { PUBLIC_API_URL: `http://127.0.0.1:${api}`, JOB_BUDGET_MS: "1", MAX_SCANNED_PAGES: "30", SCANNED_PAGES_PER_DAY: "40" } });
});
afterAll(() => stack?.stop());

const headers = { Authorization: `Bearer ${emulatorToken("scans")}` };
const call = async (method: string, path: string, body?: unknown) => (await fetch(`${stack.base}/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })).json();
async function blank(pages: number) {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages; i++) pdf.addPage([300, 400]).drawRectangle({ x: 20, y: 20, width: 100, height: 100 });
  return Buffer.from(await pdf.save());
}
async function add(pages: number, language?: string) {
  const file = await blank(pages);
  const { documentId, upload } = await call("POST", "/documents/upload", { fileName: "Bee pages.pdf", fileSize: file.length, language });
  await fetch(stack.base + upload.url, { method: "PUT", headers: { ...headers, ...upload.headers }, body: new Uint8Array(file) });
  return documentId as string;
}
async function process(documentId: string) {
  await call("POST", "/documents/process", { documentId });
  for (let i = 0; i < 400; i++) {
    await new Promise((r) => setTimeout(r, 200));
    const doc = await call("GET", `/documents/${documentId}/status`);
    if (["completed", "failed"].includes(doc.processingStatus)) return doc;
  }
  throw new Error("Timed out");
}

it("reads a long scan in parts, tries again after a failure, and makes a normal book of it", async () => {
  // The sample book's paragraphs, one to a page, padded to 25 pages with a running header and page numbers.
  const paragraphs = bookText.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  expect(paragraphs.length).toBeLessThanOrEqual(25);
  stack.services.scan = Array.from({ length: 25 }, (_, i) => [
    { layout_tag: "header", text: "RUNNING HEADER" }, ...(paragraphs[i] ? [{ layout_tag: /^chapter/i.test(paragraphs[i]) ? "section-title" : "paragraph", text: paragraphs[i] }] : []), { layout_tag: "page-number", text: String(i + 1) },
  ]);
  const id = await add(25, "en");
  stack.services.failNext.add("parse");
  expect(await process(id)).toMatchObject({ processingStatus: "failed", processingError: { code: "scan_failed", retryable: true } });
  expect(await process(id)).toMatchObject({ processingStatus: "completed" });
  expect(await call("GET", `/documents/${id}`)).toMatchObject({ scanned: true, totalPages: 25, language: "en", title: "Bee pages" });
  // Each try sent each part once, however many runs it took to wait for them.
  expect(stack.services.calls.filter((c) => c.startsWith("parse"))).toEqual(["parse:20:en-IN", "parse:5:en-IN", "parse:20:en-IN", "parse:5:en-IN"]);
  const { chapters } = await call("GET", `/documents/${id}/chapters`);
  expect(chapters.map((c: { title: string }) => c.title)).toEqual(["Inside the Hive", "The Waggle Dance"]);
  const { paragraphs: text } = await call("GET", `/chapters/${chapters[0].id}/text`);
  expect(JSON.stringify(text)).not.toContain("RUNNING HEADER");
}, 120_000);

it("refuses scans that are too long, or over the day's limit, before paying for them", async () => {
  const before = stack.services.calls.length;
  expect((await process(await add(31))).processingError).toMatchObject({ code: "scan_too_long", retryable: false });
  expect((await process(await add(16))).processingError).toMatchObject({ code: "daily_limit" });
  expect(stack.services.calls.length).toBe(before);
}, 60_000);
