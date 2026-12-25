import { ProcessingError } from "../errors";

export interface ExtractedDocument {
  title: string | null;
  text: string;
  /** Where each page starts in `text`. */
  pages: { number: number; start: number }[];
  /** False when the format has no pages (DOCX, TXT) and the numbers are only internal sections. */
  paged: boolean;
  headings: { title: string; offset: number }[];
  language: string;
}

export const FILE_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
} as const;
export type FileType = keyof typeof FILE_TYPES;

/** Its pages are pictures, so there is hardly any text to select. */
export class ScannedPdf extends ProcessingError {
  constructor(public pageCount: number) {
    super("no_text", "This PDF has little or no selectable text. It looks like a scan.", false);
  }
}
const MIN_WORDS = 150;
/** Scanning apps often stamp a few words on every page, so some text doesn't mean the page can be read. */
const SCAN_WORDS_PER_PAGE = 20;

export const tidy = (s: string) =>
  s.normalize("NFKC").replace(/\r\n?/g, "\n").replace(/\u0000/g, "").replace(/(\p{Ll})[-\u00ad]\n(\p{Ll})/gu, "$1$2").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

export async function extractDocument(data: Buffer, type: FileType): Promise<ExtractedDocument> {
  const doc = type === "pdf" ? await fromPdf(data) : type === "docx" ? await fromDocx(data) : fromText(decode(data));
  if (type === "pdf" && countWords(doc.text) < Math.max(MIN_WORDS, doc.pages.length * SCAN_WORDS_PER_PAGE)) throw new ScannedPdf(doc.pages.length);
  return finish(doc);
}
export function finish(doc: Parsed): ExtractedDocument {
  if (countWords(doc.text) < MIN_WORDS) throw new ProcessingError("no_text", `This document is too short to turn into games. It needs at least ${MIN_WORDS} words.`, false);
  return { ...doc, language: detectLanguage(doc.text) };
}
export const countWords = (s: string) => s.split(/\s+/).filter(Boolean).length;

export type Parsed = Omit<ExtractedDocument, "language">;

async function fromPdf(data: Buffer): Promise<Parsed> {
  if (!data.subarray(0, 1024).includes("%PDF-")) throw new ProcessingError("corrupted", "This file isn't a valid PDF.", false);
  const { extractOutline, extractText, getDocumentProxy, getMeta } = await import("unpdf");
  let raw: string[];
  let outline: { title: string; page: number }[] = [];
  let title: string | null = null;
  try {
    const pdf = await getDocumentProxy(new Uint8Array(data));
    raw = (await extractText(pdf, { mergePages: false })).text;
    title = String((await getMeta(pdf).catch(() => null))?.info?.Title ?? "").trim() || null;
    // Export tools often leave a file name here, which is worse than the name the reader gave the file.
    if (title && /^(microsoft|untitled)|\.\w{2,5}$/i.test(title)) title = null;
    let items = await extractOutline(pdf).catch(() => []);
    if (items.length === 1 && items[0].items.length > 1) items = items[0].items;
    outline = items.flatMap((i) => (i.targetPageNumber && i.title.trim() ? [{ title: i.title.trim(), page: i.targetPageNumber }] : []));
  } catch (e) {
    const name = e instanceof Error ? `${e.name} ${e.message}` : "";
    if (/password/i.test(name)) throw new ProcessingError("password_protected", "This PDF is password-protected. Remove the password and upload it again.", false);
    throw new ProcessingError("corrupted", "This PDF is damaged and can't be read.", false);
  }
  let text = "";
  const pages = raw.map((p, i) => {
    const start = text.length;
    text += `${tidy(p)}\n\n`;
    return { number: i + 1, start };
  });
  const headings = outline.flatMap(({ title: t, page }) => {
    const start = pages[page - 1]?.start;
    if (start === undefined) return [];
    const end = pages[page]?.start ?? text.length;
    const inPage = text.slice(start, end).toLowerCase().indexOf(t.toLowerCase());
    return [{ title: t, offset: start + Math.max(0, inPage) }];
  });
  return { title, text, pages, paged: true, headings };
}

async function fromDocx(data: Buffer): Promise<Parsed> {
  let html: string;
  try {
    const mammoth = (await import("mammoth")).default;
    html = (await mammoth.convertToHtml({ buffer: data }, { convertImage: mammoth.images.imgElement(async () => ({ src: "" })) })).value;
  } catch {
    throw new ProcessingError("corrupted", "This Word document is damaged or password-protected and can't be read.", false);
  }
  const plain = (s: string) =>
    s.replace(/<br\s*\/?>/g, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  let text = "";
  const found: { level: number; title: string; offset: number }[] = [];
  for (const [, tag, inner] of html.matchAll(/<(h[1-6]|p|li|td|th)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    const line = tidy(plain(inner));
    if (!line) continue;
    if (tag[0] === "h") found.push({ level: Number(tag[1]), title: line, offset: text.length });
    text += `${line}\n\n`;
  }
  // Chapters are the highest heading level that is used more than once.
  const level = [1, 2, 3].find((l) => found.filter((h) => h.level === l).length > 1);
  const top = found.filter((h) => h.level === 1);
  return { title: top.length === 1 ? top[0].title : null, text, pages: virtualPages(text), paged: false, headings: found.filter((h) => h.level === level) };
}

function decode(data: Buffer): string {
  if (data.includes(0) && !(data[0] === 0xff && data[1] === 0xfe)) throw new ProcessingError("corrupted", "This file isn't plain text.", false);
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder("utf-16le").decode(data);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return new TextDecoder("windows-1252").decode(data);
  }
}
function fromText(raw: string): Parsed {
  const text = tidy(raw);
  return { title: null, text, pages: virtualPages(text), paged: false, headings: [] };
}
function virtualPages(text: string) {
  const pages = [{ number: 1, start: 0 }];
  for (const m of text.matchAll(/\n\n/g)) {
    if (m.index - pages[pages.length - 1].start > 2500) pages.push({ number: pages.length + 1, start: m.index + 2 });
  }
  return pages;
}

const SCRIPTS: [string, RegExp][] = [
  ["hi", /\p{Script=Devanagari}/gu], ["bn", /\p{Script=Bengali}/gu], ["pa", /\p{Script=Gurmukhi}/gu], ["gu", /\p{Script=Gujarati}/gu], ["or", /\p{Script=Oriya}/gu],
  ["ta", /\p{Script=Tamil}/gu], ["te", /\p{Script=Telugu}/gu], ["kn", /\p{Script=Kannada}/gu], ["ml", /\p{Script=Malayalam}/gu],
];
/** By script. Marathi is told apart from Hindi by its very common words. */
export function detectLanguage(text: string): string {
  const sample = text.slice(0, 40_000);
  const latin = sample.match(/[a-z]/gi)?.length ?? 0;
  const [lang, count] = SCRIPTS.map(([l, re]) => [l, sample.match(re)?.length ?? 0] as const).sort((a, b) => b[1] - a[1])[0];
  if (count <= latin) return "en";
  return lang === "hi" && (sample.match(/(?<!\p{L})(आहे|आणि|नाही)(?!\p{L})/gu)?.length ?? 0) > 5 ? "mr" : lang;
}
