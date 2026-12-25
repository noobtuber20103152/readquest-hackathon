import { Document, HeadingLevel, Packer, Paragraph } from "docx";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { chunkText, detectChapters } from "@/lib/docs/chapters";
import { detectLanguage, extractDocument } from "@/lib/docs/extract";
import { readJson } from "@/lib/ai/json";
import { mp3Duration, splitForSpeech } from "@/lib/services/audiobooks";
import { bookText } from "./support/book";
import { silentMp3 } from "./support/providers";

const none = async () => [];
const filler = (n: number) => Array.from({ length: n }, (_, i) => `Sentence number ${i} says a little more about the subject.`).join(" ");

export async function pdfOf(pages: string[]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const text of pages) {
    const page = pdf.addPage([420, 600]);
    const lines = text.split("\n").flatMap((l) => l.match(/.{1,75}(\s|$)/g) ?? [""]);
    lines.forEach((l, i) => page.drawText(l.trim(), { x: 30, y: 565 - i * 11, size: 9, font }));
  }
  return Buffer.from(await pdf.save());
}

describe("extraction and chapters", () => {
  it("reads TXT and finds numbered chapters", async () => {
    const chapters = await detectChapters(await extractDocument(Buffer.from(bookText), "txt"), none);
    expect(chapters.map((c) => c.title)).toEqual(["Inside the Hive", "The Waggle Dance"]);
  });
  it("reads PDF pages, skipping the contents list and running headers", async () => {
    const pdf = await pdfOf([
      "Contents\nChapter 1 Roots ........ 2\nChapter 2 Leaves ........ 4",
      `Chapter 1\nRoots\n${filler(30)}`, `Chapter 1\n${filler(30)}`, `Chapter 2\nLeaves\n${filler(30)}`, `Chapter 2\n${filler(30)}`,
    ]);
    const chapters = await detectChapters(await extractDocument(pdf, "pdf"), none);
    expect(chapters.map((c) => [c.title, c.startPage, c.endPage])).toEqual([["Roots", 2, 3], ["Leaves", 4, 5]]);
  });
  it("uses DOCX headings", async () => {
    const doc = new Document({ sections: [{ children: ["One world", "Two moons"].flatMap((t) => [new Paragraph({ text: t, heading: HeadingLevel.HEADING_1 }), new Paragraph(filler(40))]) }] });
    const chapters = await detectChapters(await extractDocument(await Packer.toBuffer(doc), "docx"), none);
    expect(chapters.map((c) => c.title)).toEqual(["One world", "Two moons"]);
  });
  it("asks the AI only when there are no headings, then falls back to even sections", async () => {
    const doc = await extractDocument(Buffer.from(Array(12).fill(filler(60)).join("\n\n")), "txt");
    const helped = await detectChapters(doc, async () => [{ title: "Start", startPage: 1 }, { title: "Later", startPage: 6 }, { title: "Bogus", startPage: 999 }]);
    expect(helped.map((c) => c.title)).toEqual(["Start", "Later"]);
    const alone = await detectChapters(doc, none);
    expect(alone.length).toBeGreaterThan(2);
    expect(alone.every((c) => c.untitled)).toBe(true);
  });
  it("splits a very long chapter without losing words", async () => {
    const doc = await extractDocument(Buffer.from(`Chapter 1 Big\n\n${filler(1200)}\n\nChapter 2 Small\n\n${filler(40)}`), "txt");
    const chapters = await detectChapters(doc, none);
    expect(chapters.length).toBeGreaterThan(2);
    expect(chapters.map((c) => c.text).join(" ").match(/Sentence number/g)).toHaveLength(1240);
  });
  it.each([["not a pdf", "pdf", "corrupted"], ["%PDF-1.7 broken", "pdf", "corrupted"], ["nope", "docx", "corrupted"], ["Too short.", "txt", "no_text"]] as const)("explains bad input: %s", async (data, type, code) => {
    await expect(extractDocument(Buffer.from(data), type)).rejects.toMatchObject({ code, retryable: false });
  });
  it("recognises scripts", () => {
    expect(detectLanguage("यह एक किताब है")).toBe("hi");
    expect(detectLanguage("A plain sentence")).toBe("en");
  });
  it("chunks text without gaps", () => {
    const text = filler(200);
    expect(chunkText(text).map((c) => c.text).join(" ")).toBe(text);
  });
});

describe("speech preparation", () => {
  it("keeps every part under the limit, in order", () => {
    const parts = splitForSpeech(filler(300), 500);
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThanOrEqual(500);
    expect(parts.join(" ")).toBe(filler(300));
    expect(splitForSpeech("x".repeat(1200), 500).join("")).toBe("x".repeat(1200));
  });
  it("adds separators to long numbers but leaves years alone", () => expect(splitForSpeech("In 1973 it cost 1250000 rupees.", 500)).toEqual(["In 1973 it cost 12,50,000 rupees."]));
  it("measures MP3 length", () => expect(mp3Duration(silentMp3(1000))).toBeCloseTo(24, 1));
});

describe("reading AI replies", () => {
  it("keeps the finished items of a reply that was cut off", () => {
    const full = JSON.stringify({ questions: [{ q: 'a "quoted" } word', d: ["x"] }, { q: "b", d: ["y"] }, { q: "c", d: ["z"] }] });
    expect(readJson(full)).toEqual(JSON.parse(full));
    expect(readJson("```json\n" + full + "\n```")).toEqual(JSON.parse(full));
    expect(readJson(full.slice(0, -14))).toEqual({ questions: JSON.parse(full).questions.slice(0, 2) });
    for (let i = 0; i < full.length; i++) expect(() => readJson(full.slice(0, i))).not.toThrow();
    expect(readJson("")).toBeNull();
    expect(readJson('{"questions": [')).toBeNull();
  });
});
