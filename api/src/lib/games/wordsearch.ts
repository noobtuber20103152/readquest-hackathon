import type { Rng } from "./random";
import { shuffle } from "./random";

export type Cell = [number, number];
const DIRECTIONS: Cell[] = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]];

export function readLine(grid: string[], from: Cell, to: Cell): string | null {
  const dr = Math.sign(to[0] - from[0]);
  const dc = Math.sign(to[1] - from[1]);
  const steps = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
  if (from[0] + dr * steps !== to[0] || from[1] + dc * steps !== to[1]) return null;
  let out = "";
  for (let i = 0; i <= steps; i++) {
    const letter = grid[from[0] + dr * i]?.[from[1] + dc * i];
    if (!letter) return null;
    out += letter;
  }
  return out;
}

export function buildWordSearch(words: string[], size: number, rng: Rng) {
  for (let attempt = 0; attempt < 80; attempt++) {
    const grid: (string | null)[][] = Array.from({ length: size }, () => Array<string | null>(size).fill(null));
    const placements: { word: string; from: Cell; to: Cell }[] = [];
    for (const word of [...words].sort((a, b) => b.length - a.length)) {
      const spots: { from: Cell; d: Cell }[] = [];
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) for (const d of DIRECTIONS) spots.push({ from: [r, c], d });
      const spot = shuffle(spots, rng).find(({ from: [r, c], d: [dr, dc] }) => {
        const er = r + dr * (word.length - 1);
        const ec = c + dc * (word.length - 1);
        if (er < 0 || ec < 0 || er >= size || ec >= size) return false;
        return [...word].every((ch, i) => (grid[r + dr * i][c + dc * i] ?? ch) === ch);
      });
      if (!spot) break;
      const { from: [r, c], d: [dr, dc] } = spot;
      [...word].forEach((ch, i) => (grid[r + dr * i][c + dc * i] = ch));
      placements.push({ word, from: [r, c], to: [r + dr * (word.length - 1), c + dc * (word.length - 1)] });
    }
    if (placements.length < words.length) continue;
    const letters = "ABCDEFGHIJKLMNOPRSTUVWY";
    const rows = grid.map((row) => row.map((ch) => ch ?? letters[Math.floor(rng() * letters.length)]).join(""));
    if (placements.every((p) => readLine(rows, p.from, p.to) === p.word)) return { grid: rows, placements };
  }
  return null;
}
