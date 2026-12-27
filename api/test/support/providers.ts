import { createServer, type IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { PDFDocument } from "pdf-lib";
import { bookText, respond } from "./book";
import { inScript } from "./scripts";

/** Local stand-ins for the Sarvam and Upstash HTTP APIs, so tests run the real client code without keys or cost. */
export interface Providers {
  calls: string[];
  /** The language of each request to the stand-in voice. */
  voiced: string[];
  failNext: Set<string>;
  /** What the stand-in for Saaras "hears" next, whatever the recording holds. */
  heard: string;
  /** The language and mode of the last recording sent to it. */
  heardIn: string;
  /** How long the stand-in AI model thinks before each reply. */
  thinkMs: number;
  /** What the stand-in for Parse reads on each page of the next scan. */
  scan: { layout_tag: string; text: string }[][];
  vectors: Map<string, { data: string; metadata: Record<string, unknown> }>;
  close(): void;
}
const read = async (req: IncomingMessage) => {
  let s = "";
  for await (const c of req) s += c;
  return s ? JSON.parse(s) : null;
};
/** The sample book photographed as two pages, one for each chapter. */
const samplePages: Providers["scan"] = bookText.split(/\n(?=Chapter 2)/i).map((page) => page.split(/\n\s*\n/).filter((t) => t.trim()).map((text) => ({ layout_tag: /^chapter/i.test(text.trim()) ? "section-title" : "paragraph", text })));
/** Valid silent MP3: MPEG-2 layer III, 48 kbps, 24 kHz, 24 ms a frame. */
export function silentMp3(frames: number) {
  const frame = Buffer.alloc(144);
  frame.set([0xff, 0xf3, 0x64, 0xc4]);
  return Buffer.concat(Array(frames).fill(frame));
}

export async function startProviders(port: number): Promise<Providers> {
  const calls: string[] = [];
  const voiced: string[] = [];
  const failNext = new Set<string>();
  const state = { heard: "", heardIn: "", thinkMs: Number(process.env.SAMPLE_THINK_MS ?? 0), scan: samplePages };
  const readings = new Map<string, { first: number; count: number; asked: number; fails: boolean }>();
  const vectors: Providers["vectors"] = new Map();
  const seen = new Set<string>();
  const server = createServer(async (req, res) => {
    if (req.url === "/speech-to-text") {
      const form = await new Response(Readable.toWeb(req) as ReadableStream, { headers: { "Content-Type": req.headers["content-type"]! } }).formData();
      calls.push("stt");
      state.heardIn = `${form.get("language_code")} ${form.get("mode")}`;
      const file = form.get("file") as File;
      const good = file?.size && form.get("model") === "saaras:v4" && ["translit", "transcribe"].includes(String(form.get("mode"))) && JSON.parse(String(form.get("keyterms"))).length > 1;
      if (failNext.delete("stt") || !good) return void res.writeHead(400).end("{}");
      return void res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ transcript: state.heard }));
    }
    const [, job, part] = /^\/doc-ai\/v1\/job\/([^/]+)(?:\/(\w+))?$/.exec(req.url ?? "") ?? [];
    if (job) {
      const send = (status: number, json: unknown) => void res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(json));
      if (job === "parse") {
        const form = await new Response(Readable.toWeb(req) as ReadableStream, { headers: { "Content-Type": req.headers["content-type"]! } }).formData();
        const key = String(req.headers["idempotency-key"]);
        const count = (await PDFDocument.load(await (form.get("file") as File).arrayBuffer())).getPageCount();
        if (count > 20 || form.get("output_format") !== "json") return send(400, { error: "bad request" });
        calls.push(`parse:${count}:${form.get("language") ?? "any"}`);
        readings.set(key, readings.get(key) ?? { first: Number(key.split("-").at(-1)), count, asked: 0, fails: failNext.delete("parse") });
        return send(202, { job_id: key, status: "pending" });
      }
      const reading = readings.get(decodeURIComponent(job));
      if (!reading) return send(404, {});
      const status = reading.asked++ < 1 ? "running" : reading.fails ? "failed" : "completed";
      if (part === "status") return send(200, { job_id: job, status, documents: [{ status, ...(reading.fails && { error: { code: "OCR_FAILED", message: "forced failure", retryable: true } }) }] });
      // Out of order, because only `reading_order` is promised.
      const pages = state.scan.slice(reading.first - 1, reading.first - 1 + reading.count).map((blocks, i) => ({ page_num: i + 1, blocks: blocks.map((b, n) => ({ ...b, reading_order: n + 1 })).reverse() }));
      return send(200, { job_id: job, type: "digitise", status, documents: [{ pages }] });
    }
    const body = await read(req);
    const send = (status: number, json: unknown) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(json));
    const url = req.url ?? "";
    if (url === "/v1/chat/completions") {
      const name: string = body.response_format.json_schema.name;
      calls.push(name);
      await new Promise((r) => setTimeout(r, state.thinkMs));
      if (failNext.delete(name)) return send(402, { error: "forced failure" });
      const prompt: string = body.messages[1].content;
      if (name.startsWith("localise_")) {
        const language = /learning games in (\w+)/.exec(body.messages[0].content)![1];
        const items = JSON.parse(/<items>\n([\s\S]*)\n<\/items>/.exec(prompt)![1]) as Record<string, unknown>[];
        // The first time, one item stays in English and one goes missing, as real models sometimes do.
        const slip = !seen.has(name + language);
        seen.add(name + language);
        const rewritten = items.map((item, i) => (slip && i === 1 ? item : inScript(item, language)));
        return send(200, { choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ items: slip && items.length > 2 ? rewritten.slice(0, -1) : rewritten }) } }] });
      }
      const key = name + prompt.includes("Karl von Frisch");
      const first = !seen.has(key);
      seen.add(key);
      const content = JSON.stringify(respond(name, prompt, first));
      // The first set of questions is cut off partway, and the first pairs reply is all reasoning, as real models sometimes do.
      if (first && name === "questions") return send(200, { choices: [{ finish_reason: "length", message: { content: content.slice(0, content.length * 0.6) } }] });
      if (first && name === "pairs") return send(200, { choices: [{ finish_reason: "length", message: { content: null, reasoning_content: "…" } }] });
      return send(200, { choices: [{ finish_reason: "stop", message: { content } }] });
    }
    if (url === "/text-to-speech") {
      calls.push("tts");
      if (failNext.delete("tts")) return send(400, { error: "forced failure" });
      if (!body.language_code || body.text.length > 2500) return send(422, { error: "bad request" });
      voiced.push(body.language_code);
      return send(200, { audios: [silentMp3(Math.ceil((body.text.length / 15) * (1000 / 24))).toString("base64")] });
    }
    if (url === "/translate") {
      calls.push("translate");
      if (failNext.delete("translate")) return send(400, { error: "forced failure" });
      if (body.input.length > 2000 || body.model !== "sarvam-translate:v1" || body.source_language_code === body.target_language_code) return send(422, { error: "bad request" });
      return send(200, { translated_text: `(${body.target_language_code}) ${body.input}`, source_language_code: body.source_language_code });
    }
    if (url === "/upsert-data") {
      for (const v of [body].flat()) vectors.set(v.id, v);
      return send(200, { result: "Success" });
    }
    if (url === "/query-data") {
      const want = Object.fromEntries([...body.filter.matchAll(/(\w+) = '([^']*)'/g)].map((m) => [m[1], m[2]]));
      const words: string[] = body.data.toLowerCase().split(/\W+/).filter((w: string) => w.length > 3);
      const result = [...vectors.entries()]
        .filter(([, v]) => Object.entries(want).every(([k, x]) => v.metadata[k] === x))
        .map(([id, v]) => ({ id, score: words.filter((w) => v.data.toLowerCase().includes(w)).length / words.length, metadata: v.metadata }))
        .sort((a, b) => b.score - a.score).slice(0, body.topK);
      return send(200, { result });
    }
    if (url === "/delete") {
      let deleted = 0;
      for (const id of [...vectors.keys()]) if (id.startsWith(body.prefix) && vectors.delete(id)) deleted++;
      return send(200, { result: { deleted } });
    }
    send(404, { error: `no stand-in for ${url}` });
  });
  await new Promise<void>((r) => server.listen(port, "127.0.0.1", r));
  return Object.assign(state, { calls, voiced, failNext, vectors, close: () => server.close() });
}
