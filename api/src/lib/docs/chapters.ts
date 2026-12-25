import type { ChapterBoundary } from "../ai/types";
import { countWords, type ExtractedDocument } from "./extract";

export interface Chapter {
  title: string;
  /** True when no heading was found, so the AI should name this section. */
  untitled: boolean;
  text: string;
  startPage: number;
  endPage: number;
  /** Page starts, relative to `text`. */
  pages: { number: number; start: number }[];
}
interface Mark {
  title: string;
  offset: number;
  untitled?: boolean;
}
const MIN_WORDS = 250;
const MAX_WORDS = 5000;
const SECTION_WORDS = 1800;
const NUMBER = "(?:\\d{1,3}|[ivxlc]{1,7}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)";
const HEADING = new RegExp(`^(chapter|unit|lesson|module|part|अध्याय|पाठ)\\s+(${NUMBER}|[०-९]{1,3})\\b[\\s.:—–-]*(.*)$`, "iu");
const SKIP = /^(table of )?contents?$|^(copyright|dedication|acknowledge?ments?|bibliography|references|index|about the authors?|also by|title page|cover|further reading|notes)\b/i;

export async function detectChapters(doc: ExtractedDocument, assist: (pages: { number: number; opening: string }[]) => Promise<ChapterBoundary[]>): Promise<Chapter[]> {
  let marks: Mark[] = doc.headings.length >= 2 ? doc.headings : numberedHeadings(doc.text);
  if (marks.length < 2 && doc.pages.length >= 3 && countWords(doc.text) > SECTION_WORDS * 1.5) {
    const boundaries = await assist(doc.pages.slice(0, 600).map((p, i) => ({ number: p.number, opening: doc.text.slice(p.start, Math.min(p.start + 220, doc.pages[i + 1]?.start ?? doc.text.length)).replace(/\s+/g, " ") })));
    marks = fromBoundaries(doc, boundaries);
  }
  if (marks.length < 2) marks = bySize(doc.text);
  return assemble(doc, marks);
}

export function numberedHeadings(text: string): Mark[] {
  const hits: (Mark & { key: string })[] = [];
  let offset = 0;
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    const m = line.length <= 110 ? HEADING.exec(line.trim()) : null;
    if (m) {
      const key = `${m[1]} ${m[2]}`.toLowerCase();
      // Many books put the name on the line below "Chapter 3".
      const below = lines.slice(i + 1, i + 3).find((l) => l.trim());
      const name = m[3].replace(/[\s.]*\d+$/, "").trim() || (below && below.length <= 80 && !/[.,;]$/.test(below.trim()) ? below.trim() : "");
      hits.push({ key, offset, title: name || `${m[1]} ${m[2]}` });
    }
    offset += line.length + 1;
  });
  // Running headers repeat a heading on every page; a contents list packs many with no text between.
  const distinct = hits.filter((h, i) => h.key !== hits[i - 1]?.key);
  const real = distinct.filter((h, i) => countWords(text.slice(h.offset, distinct[i + 1]?.offset ?? text.length)) >= 80);
  const seen = new Set<string>();
  return real.filter((h) => !seen.has(h.key) && seen.add(h.key));
}
function fromBoundaries(doc: ExtractedDocument, found: ChapterBoundary[]): Mark[] {
  const marks: Mark[] = [];
  for (const b of [...found].sort((a, c) => a.startPage - c.startPage)) {
    const page = doc.pages.find((p) => p.number === b.startPage);
    if (!page || typeof b.title !== "string" || !b.title.trim() || marks.at(-1)?.offset === page.start) continue;
    marks.push({ title: b.title.trim(), offset: page.start });
  }
  return marks;
}
function bySize(text: string, target = SECTION_WORDS): Mark[] {
  const parts = Math.max(1, Math.round(countWords(text) / target));
  const marks: Mark[] = [{ title: "Section 1", offset: 0, untitled: true }];
  for (let i = 1; i < parts; i++) {
    const ideal = Math.floor((text.length * i) / parts);
    const breakAt = ["\n\n", ". ", " "].map((s) => [s, text.indexOf(s, ideal)] as const).find(([, at]) => at > 0 && at - ideal < 3000);
    if (breakAt) marks.push({ title: `Section ${marks.length + 1}`, offset: breakAt[1] + breakAt[0].length, untitled: true });
  }
  return marks;
}

function assemble(doc: ExtractedDocument, marks: Mark[]): Chapter[] {
  const sorted = [...marks].sort((a, b) => a.offset - b.offset);
  if (countWords(doc.text.slice(0, sorted[0].offset)) >= MIN_WORDS && !/\bcontents\b/i.test(doc.text.slice(0, sorted[0].offset))) sorted.unshift({ title: "Introduction", offset: 0 });
  let spans = sorted
    .map((m, i) => ({ ...m, end: sorted[i + 1]?.offset ?? doc.text.length }))
    .filter((s) => !SKIP.test(s.title.trim()));
  // Fold very short sections into a neighbour that touches them, so no text is lost.
  for (let i = 0; i < spans.length && spans.length > 1; ) {
    const s = spans[i];
    if (countWords(doc.text.slice(s.offset, s.end)) >= MIN_WORDS) i++;
    else if (spans[i - 1]?.end === s.offset) spans.splice(i - 1, 2, { ...spans[i - 1], end: s.end });
    else if (spans[i + 1]?.offset === s.end) spans.splice(i, 2, { ...spans[i + 1], offset: s.offset });
    else spans.splice(i, 1);
  }
  if (!spans.length) spans = [{ title: "Section 1", offset: 0, end: doc.text.length, untitled: true }];
  return spans.flatMap((s) => {
    const text = doc.text.slice(s.offset, s.end);
    if (countWords(text) <= MAX_WORDS) return [slice(doc, s.title, !!s.untitled, s.offset, s.end)];
    const cuts = bySize(text, MAX_WORDS * 0.8);
    return cuts.map((c, i) => slice(doc, `${s.title} (part ${i + 1})`, false, s.offset + c.offset, s.offset + (cuts[i + 1]?.offset ?? text.length)));
  });
}
function slice(doc: ExtractedDocument, title: string, untitled: boolean, start: number, end: number): Chapter {
  const first = doc.pages.findLastIndex((p) => p.start <= start);
  const pages = doc.pages.slice(Math.max(0, first)).filter((p) => p.start < end).map((p) => ({ number: p.number, start: Math.max(0, p.start - start) }));
  return { title: title.replace(/\s+/g, " ").slice(0, 120), untitled, text: doc.text.slice(start, end).trim(), startPage: pages[0].number, endPage: pages.at(-1)!.number, pages };
}

export function chunkText(text: string, target = 900): { text: string; start: number }[] {
  const chunks: { text: string; start: number }[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + target);
    if (end < text.length) {
      const window = text.slice(start + target * 0.5, end + 300);
      const cut = [/\n\n/, /[.!?।]\s/, /\s/].map((re) => re.exec(window)).find(Boolean);
      if (cut) end = start + target * 0.5 + cut.index + cut[0].length;
    }
    const piece = text.slice(start, end);
    if (piece.trim()) chunks.push({ text: piece.trim(), start });
    start = end;
  }
  return chunks;
}
