import type { ReadPage } from "../ai/types";
import { numberedHeadings } from "./chapters";
import { tidy, type Parsed } from "./extract";

/** Repeated on every page, or not words at all. */
const FURNITURE = /^(header|footer|page-number|folio|image|figure|picture|photo)$/;

/** Tables arrive as HTML, and titles can carry Markdown signs. */
const plain = (s: string) =>
  tidy(s.replace(/<\/(td|th)>/gi, " ").replace(/<(br|\/tr|\/p)\b[^>]*>/gi, "\n").replace(/<\/?[a-z][^>]*>/gi, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/^#{1,6}\s+/gm, "").replace(/\*\*(.+?)\*\*/g, "$1"));

/** Puts the pages of a scan back together as one document, with its chapters marked. */
export function fromScan(read: ReadPage[], pageCount: number): Parsed {
  const byNumber = new Map(read.map((p) => [p.number, p]));
  const pages: Parsed["pages"] = [];
  const titles: Record<"chapter" | "section", Parsed["headings"]> = { chapter: [], section: [] };
  let text = "";
  for (let number = 1; number <= pageCount; number++) {
    pages.push({ number, start: text.length });
    for (const block of byNumber.get(number)?.blocks ?? []) {
      const words = FURNITURE.test(block.kind) ? "" : plain(block.text);
      if (!words) continue;
      const title = words.replace(/\s+/g, " ");
      const list = block.kind === "chapter-title" ? titles.chapter : /^(headline|section-title)$/.test(block.kind) ? titles.section : null;
      // A title repeated at the top of later pages is still the same chapter.
      if (list && title.length <= 110 && list.at(-1)?.title !== title) list.push({ title, offset: text.length });
      text += `${words}\n\n`;
    }
  }
  // "Chapter 3" in the text says more than a heading that could be any small section.
  const headings = titles.chapter.length >= 2 ? titles.chapter : numberedHeadings(text).length >= 2 ? [] : titles.section;
  return { title: null, text, pages, paged: true, headings };
}
