/**
 * Reads a model's JSON reply. If the reply was cut off, keeps everything up to the last finished value,
 * so 11 good questions out of 12 are not thrown away. Each item is still checked on its own afterwards.
 */
export function readJson(content: string): Record<string, unknown> | null {
  const text = content.replace(/<think>[\s\S]*?<\/think>/g, "");
  const start = text.indexOf("{");
  if (start < 0) return null;
  const open: string[] = [];
  let inString = false;
  let cut = "";
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") open.push("}");
    else if (ch === "[") open.push("]");
    else if (ch === "}" || ch === "]") {
      open.pop();
      const upTo = text.slice(start, i + 1);
      if (!open.length) return parse(upTo);
      cut = upTo + [...open].reverse().join("");
    }
  }
  return cut ? parse(cut) : null;
}
function parse(json: string) {
  try {
    const value: unknown = JSON.parse(json);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
