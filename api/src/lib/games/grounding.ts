/** Finds quotes in a chapter while ignoring case, punctuation, line breaks and hyphenation. */
export class SourceText {
  private normal = "";
  private origin: number[] = [];
  constructor(
    readonly text: string,
    private pages: { number: number; start: number }[],
  ) {
    let gap = true;
    let out = "";
    let i = 0;
    for (const ch of text) {
      if (/[\p{L}\p{N}\p{M}]/u.test(ch)) {
        for (const c of ch.toLowerCase()) {
          out += c;
          for (let k = 0; k < c.length; k++) this.origin.push(i);
        }
        gap = false;
      } else if (!gap && !/['’\u00ad]/.test(ch)) {
        out += " ";
        this.origin.push(i);
        gap = true;
      }
      i += ch.length;
    }
    this.normal = out;
  }

  /** Offset of the quote in the chapter, or -1 when the chapter does not support it. */
  locate(quote: string): number {
    const q = normalize(quote);
    if (q.length < 8) return -1;
    const exact = this.normal.indexOf(q);
    if (exact >= 0) return this.origin[exact];
    // Allow small slips such as a dropped word, but require most of the phrase to be present.
    const words = q.split(" ");
    if (words.length < 6) return -1;
    const grams = words.slice(0, -3).map((_, i) => words.slice(i, i + 4).join(" "));
    const hits = grams.map((g) => this.normal.indexOf(g)).filter((n) => n >= 0);
    return hits.length / grams.length >= 0.6 ? this.origin[Math.min(...hits)] : -1;
  }
  containsWord(word: string): boolean {
    const w = normalize(word);
    return w.length > 0 && ` ${this.normal} `.includes(` ${w}`);
  }
  pageAt(offset: number): number {
    let page = this.pages[0]?.number ?? 1;
    for (const p of this.pages) if (p.start <= offset) page = p.number;
    return page;
  }
}
export const normalize = (s: string) =>
  s.toLowerCase().replace(/['’\u00ad]/g, "").replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
