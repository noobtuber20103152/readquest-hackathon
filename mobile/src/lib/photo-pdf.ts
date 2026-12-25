/** The size and number of color channels, from the JPEG's own header. */
function jpegInfo(jpg: Uint8Array) {
  for (let i = 2; i + 9 < jpg.length; ) {
    const marker = jpg[i + 1];
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (jpg[i] === 0xff && isFrame) return { height: jpg[i + 5] * 256 + jpg[i + 6], width: jpg[i + 7] * 256 + jpg[i + 8], channels: jpg[i + 9] };
    i += 2 + jpg[i + 2] * 256 + jpg[i + 3];
  }
  throw new Error("Not a JPEG");
}

/** A PDF with one JPEG on each page. The photos go in as they are, so nothing is lost or compressed twice. */
export function photoPdf(photos: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const add = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? Uint8Array.from(part, (c) => c.charCodeAt(0)) : part;
    parts.push(bytes);
    size += bytes.length;
  };
  const object = (dictionary: string, stream?: string | Uint8Array) => {
    offsets.push(size);
    add(`${offsets.length} 0 obj\n${dictionary}\n`);
    if (stream) {
      add("stream\n");
      add(stream);
      add("\nendstream\n");
    }
    add("endobj\n");
  };
  add("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  // Each photo takes three objects: the page, what to draw, and the picture.
  object(`<< /Type /Pages /Count ${photos.length} /Kids [${photos.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`);
  photos.forEach((jpg, i) => {
    const { width, height, channels } = jpegInfo(jpg);
    const page = 3 + i * 3;
    const draw = `q ${width} 0 0 ${height} 0 0 cm /Photo Do Q`;
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents ${page + 1} 0 R /Resources << /XObject << /Photo ${page + 2} 0 R >> >> >>`);
    object(`<< /Length ${draw.length} >>`, draw);
    object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /${channels === 1 ? "DeviceGray" : "DeviceRGB"} /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
  });
  const index = size;
  add(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  add(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${index}\n%%EOF\n`);
  const pdf = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    pdf.set(part, at);
    at += part.length;
  }
  return pdf;
}
