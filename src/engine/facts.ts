// Facts and their heat-map axes (PLAN §3.1, S7, S10). makeFact and factId are the plan's code.
import type { Fact, FactId, Op } from './game/types';

/** Canonical operation order (§2.6 configKey, §3.1 pool order). */
export const OPS_ORDER: readonly Op[] = ['add', 'sub', 'mul', 'div'];

/** Facts span 0–12 on both axes (S7, S10). */
export const AXIS_MAX = 12;

export function makeFact(op: Op, row: number, col: number): Fact {
  switch (op) {
    case 'add':
      return { op, row, col, left: row, right: col, answer: row + col };
    case 'mul':
      return { op, row, col, left: row, right: col, answer: row * col };
    case 'sub':
      return { op, row, col, left: row + col, right: row, answer: col }; // row = subtrahend, col = difference
    case 'div':
      if (row === 0) throw new RangeError('divisor 0 is not a fact');
      return { op, row, col, left: row * col, right: row, answer: col }; // row = divisor, col = quotient
  }
}

export const factId = (f: Pick<Fact, 'op' | 'row' | 'col'>): FactId => `${f.op}:${f.row}:${f.col}`;

/** True when (op, row, col) is a heat-map cell that holds a fact (÷ row 0 does not, §3.4). */
export function isValidCell(op: Op, row: number, col: number): boolean {
  const inAxis = (n: number) => Number.isInteger(n) && n >= 0 && n <= AXIS_MAX;
  if (!OPS_ORDER.includes(op) || !inAxis(row) || !inAxis(col)) return false;
  return !(op === 'div' && row === 0);
}

/** Parses a FactId back into a Fact. Throws on anything that is not a valid cell. */
export function factFromId(id: FactId): Fact {
  const parts = id.split(':');
  const op = parts[0] as Op;
  const row = Number(parts[1]);
  const col = Number(parts[2]);
  if (parts.length !== 3 || !isValidCell(op, row, col)) throw new RangeError('not a fact id');
  return makeFact(op, row, col);
}

/** Valid cells per operation: 169, 169, 169, 156 (§3.1). */
export function poolSize(op: Op): number {
  return op === 'div' ? 156 : 169;
}

/**
 * The pool for the chosen operations (§3.2 step 1), in canonical order: operations as
 * OPS_ORDER, then row, then column. 156 to 663 facts. Duplicate operations count once.
 */
export function poolFor(ops: readonly Op[]): FactId[] {
  const pool: FactId[] = [];
  for (const op of OPS_ORDER) {
    if (!ops.includes(op)) continue;
    for (let row = op === 'div' ? 1 : 0; row <= AXIS_MAX; row++) {
      for (let col = 0; col <= AXIS_MAX; col++) pool.push(factId({ op, row, col }));
    }
  }
  return pool;
}
