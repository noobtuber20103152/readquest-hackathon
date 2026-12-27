import type { Rng } from "./random";
import { shuffle } from "./random";

export interface Placement {
  word: string;
  row: number;
  col: number;
  dir: "across" | "down";
}
const key = (r: number, c: number) => `${r},${c}`;

/** Returns null when the letters clash or two words would touch without crossing. */
function crossings(grid: Map<string, string>, p: Placement): number | null {
  const [dr, dc] = p.dir === "across" ? [0, 1] : [1, 0];
  const at = (r: number, c: number) => grid.get(key(r, c));
  if (at(p.row - dr, p.col - dc) || at(p.row + dr * p.word.length, p.col + dc * p.word.length)) return null;
  let crossed = 0;
  for (let i = 0; i < p.word.length; i++) {
    const r = p.row + dr * i;
    const c = p.col + dc * i;
    const here = at(r, c);
    if (here) {
      if (here !== p.word[i]) return null;
      crossed++;
    } else if (at(r + dc, c + dr) || at(r - dc, c - dr)) return null;
  }
  return crossed;
}
const cellsOf = (p: Placement) =>
  [...p.word].map((letter, i) => ({ letter, row: p.row + (p.dir === "down" ? i : 0), col: p.col + (p.dir === "across" ? i : 0) }));

export function buildCrossword(words: string[], rng: Rng, { maxWords = 9, minLength = 3, maxSize = 11, tries = 60 } = {}) {
  let best: { placements: Placement[]; rows: number; cols: number; score: number } | null = null;
  const pool = [...new Set(words)].filter((w) => w.length >= minLength && w.length <= maxSize);
  for (let t = 0; t < tries; t++) {
    const order = shuffle(pool, rng).sort((a, b) => b.length - a.length + (rng() - 0.5) * 4);
    const grid = new Map<string, string>();
    const placed: Placement[] = [];
    const box = { r0: 0, c0: 0, r1: 0, c1: 0 };
    for (const word of order) {
      if (placed.length >= maxWords) break;
      const options: { p: Placement; crossed: number; area: number }[] = [];
      if (!placed.length) options.push({ p: { word, row: 0, col: 0, dir: "across" }, crossed: 0, area: 0 });
      for (const [pos, letter] of grid) {
        const [r, c] = pos.split(",").map(Number);
        for (let i = 0; i < word.length; i++) {
          if (word[i] !== letter) continue;
          for (const dir of ["across", "down"] as const) {
            const p: Placement = { word, dir, row: dir === "down" ? r - i : r, col: dir === "across" ? c - i : c };
            const crossed = crossings(grid, p);
            if (!crossed || crossed === word.length) continue;
            const end = cellsOf(p).at(-1)!;
            const rows = Math.max(box.r1, end.row) - Math.min(box.r0, p.row) + 1;
            const cols = Math.max(box.c1, end.col) - Math.min(box.c0, p.col) + 1;
            if (rows <= maxSize && cols <= maxSize) options.push({ p, crossed, area: rows * cols });
          }
        }
      }
      const pick = options.sort((a, b) => b.crossed - a.crossed || a.area - b.area)[0]?.p;
      if (!pick) continue;
      placed.push(pick);
      for (const cell of cellsOf(pick)) {
        grid.set(key(cell.row, cell.col), cell.letter);
        box.r0 = Math.min(box.r0, cell.row);
        box.c0 = Math.min(box.c0, cell.col);
        box.r1 = Math.max(box.r1, cell.row);
        box.c1 = Math.max(box.c1, cell.col);
      }
    }
    const rows = box.r1 - box.r0 + 1;
    const cols = box.c1 - box.c0 + 1;
    const score = placed.length * 100 - rows * cols;
    if (!best || score > best.score) {
      best = { score, rows, cols, placements: placed.map((p) => ({ ...p, row: p.row - box.r0, col: p.col - box.c0 })) };
    }
  }
  return best;
}

/** Independent check of a finished grid: no clashes, no stray touching words, everything connected. */
export function verifyCrossword(rows: number, cols: number, placements: Placement[]): boolean {
  const grid = new Map<string, string>();
  for (const p of placements) {
    for (const c of cellsOf(p)) {
      if (c.row < 0 || c.col < 0 || c.row >= rows || c.col >= cols) return false;
      const k = key(c.row, c.col);
      if (grid.has(k) && grid.get(k) !== c.letter) return false;
      grid.set(k, c.letter);
    }
  }
  const runs = new Set<string>();
  for (const dir of ["across", "down"] as const) {
    const [dr, dc] = dir === "across" ? [0, 1] : [1, 0];
    for (const pos of grid.keys()) {
      const [r, c] = pos.split(",").map(Number);
      if (grid.has(key(r - dr, c - dc))) continue;
      let word = "";
      while (grid.has(key(r + dr * word.length, c + dc * word.length))) word += grid.get(key(r + dr * word.length, c + dc * word.length));
      if (word.length > 1) runs.add(`${word}@${pos}@${dir}`);
    }
  }
  if (runs.size !== placements.length || !placements.every((p) => runs.has(`${p.word}@${key(p.row, p.col)}@${p.dir}`))) return false;
  const start = grid.keys().next().value;
  if (!start) return false;
  const seen = new Set([start]);
  for (const pos of seen) {
    const [r, c] = pos.split(",").map(Number);
    for (const n of [key(r + 1, c), key(r - 1, c), key(r, c + 1), key(r, c - 1)]) if (grid.has(n)) seen.add(n);
  }
  return seen.size === grid.size;
}
