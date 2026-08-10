import type { BingoEntry } from "../types";

export const GRID_SIZE = 4;
export const SLOT_COUNT = GRID_SIZE * GRID_SIZE;

export function countBingoLines(entries: Pick<BingoEntry, "position" | "status">[]): number {
  if (entries.length !== SLOT_COUNT) return 0;
  const approved = new Array(SLOT_COUNT).fill(false);
  for (const e of entries) approved[e.position] = e.status === "approved";

  let lines = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    if ([...Array(GRID_SIZE)].every((_, c) => approved[r * GRID_SIZE + c])) lines++;
  }
  for (let c = 0; c < GRID_SIZE; c++) {
    if ([...Array(GRID_SIZE)].every((_, r) => approved[r * GRID_SIZE + c])) lines++;
  }
  if ([...Array(GRID_SIZE)].every((_, i) => approved[i * GRID_SIZE + i])) lines++;
  if ([...Array(GRID_SIZE)].every((_, i) => approved[i * GRID_SIZE + (GRID_SIZE - 1 - i)]))
    lines++;

  return lines;
}
