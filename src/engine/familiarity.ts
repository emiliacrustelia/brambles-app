// Familiarity classification (PLAN §7.4, S19, A14) and the fact-map model (§3.4). Pure: it takes
// the rows of Q8 and returns cell statuses and orderings. Raw medians only: the adaptive typing and
// pace corrections never apply to the map (S19). Bands come from `bands.ts` (client decision
// 2026-12-11), so the map and the selector put a fact in the same level.
import { familiarityBands, familiarityLevel } from './bands';
import { AXIS_MAX, isValidCell, makeFact } from './facts';
import type { CellStatus, Op } from './game/types';

/** Fewer attempts than this: "not yet tried" (S19). */
export const MIN_ATTEMPTS = 3;
/** More than this share of misses (wrong, skipped, timed out): "often wrong" (S19). */
export const MAX_MISS_SHARE = 0.2;

export function classifyCell(
  op: Op,
  row: number,
  col: number,
  n: number,
  nRight: number,
  medianMs: number | null,
): CellStatus {
  if (!isValidCell(op, row, col)) return { kind: 'na' };
  if (n < MIN_ATTEMPTS) return { kind: 'notTried', n };
  const misses = n - nRight; // wrong + skipped + timed_out
  if (misses / n > MAX_MISS_SHARE) return { kind: 'unreliable', n, misses };
  // At least 3 rights are guaranteed here (n >= 3 and at most 20% misses), so the median exists.
  const ms = medianMs as number;
  const level = familiarityLevel(ms, familiarityBands(makeFact(op, row, col)));
  return { kind: 'known', level, medianMs: ms, n };
}

/** One Q8 row, as far as the map needs it. */
export interface FamiliarityRow {
  readonly fact_row: number;
  readonly fact_col: number;
  readonly n: number;
  readonly n_right: number;
  readonly median_ms: number | null;
}

export interface MapCell {
  readonly op: Op;
  readonly row: number;
  readonly col: number;
  readonly n: number;
  readonly nRight: number;
  readonly status: CellStatus;
}

/** All 169 cells of one operation (÷ row 0 is `na`), rows top to bottom, then columns. */
export function buildFactMap(op: Op, rows: readonly FamiliarityRow[]): MapCell[] {
  const byKey = new Map(rows.map((r) => [`${r.fact_row}:${r.fact_col}`, r]));
  const cells: MapCell[] = [];
  for (let row = 0; row <= AXIS_MAX; row++) {
    for (let col = 0; col <= AXIS_MAX; col++) {
      const r = byKey.get(`${row}:${col}`);
      const n = r?.n ?? 0;
      const nRight = r?.n_right ?? 0;
      cells.push({ op, row, col, n, nRight, status: classifyCell(op, row, col, n, nRight, r?.median_ms ?? null) });
    }
  }
  return cells;
}

/** True when no cell has any attempt, so the map shows "Play a few games" (§8.2). */
export const isEmptyMap = (cells: readonly MapCell[]): boolean => cells.every((c) => c.n === 0);

const rank = (c: MapCell): number => (c.status.kind === 'unreliable' ? 0 : c.status.kind === 'known' ? 1 : 2);

/**
 * The "Show as list" order (§8.2): often wrong first (largest share of misses first), then known
 * facts from slowest to fastest, then not tried (those with some attempts first). ÷ row 0 is left out.
 */
export function listOrder(cells: readonly MapCell[]): MapCell[] {
  return cells
    .filter((c) => c.status.kind !== 'na')
    .sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      if (a.status.kind === 'unreliable' && b.status.kind === 'unreliable') {
        const share = b.status.misses / b.status.n - a.status.misses / a.status.n;
        if (share !== 0) return share;
      } else if (a.status.kind === 'known' && b.status.kind === 'known') {
        if (a.status.level !== b.status.level) return a.status.level - b.status.level;
        if (a.status.medianMs !== b.status.medianMs) return b.status.medianMs - a.status.medianMs;
      } else if (b.n !== a.n) {
        return b.n - a.n;
      }
      return a.row - b.row || a.col - b.col;
    });
}
