// Fixtures for the adaptive-practice tests (PLAN §4.9): Q9 and Q10 rows built the way the
// database would return them, and snapshots for chosen operations.
import { makeFact } from '@/engine/facts';
import type { Op, Outcome } from '@/engine/game/types';
import type { FactAttemptRow, FactStatsSnapshot, PaceRow } from '@/engine/selector';

export const DAY = 86_400_000;
export const START = Date.UTC(2027, 0, 10, 16, 0, 0);

let nextId = 1;

export interface RowSpec {
  readonly outcome?: Outcome;
  /** Thinking time: shown → first key. */
  readonly thinkMs?: number;
  /** Time per keystroke after the first (digits and ✓). */
  readonly keyMs?: number;
  readonly afterCountdown?: boolean;
  /** Days before START. */
  readonly daysAgo?: number;
}

/** One attempt row for (op, row, col), typed like the child would: first digit, rest, ✓. */
export function attemptRow(op: Op, row: number, col: number, spec: RowSpec = {}): FactAttemptRow {
  const answer = makeFact(op, row, col).answer;
  const keys = String(answer).length + 1;
  const think = spec.thinkMs ?? 1500;
  const keyMs = spec.keyMs ?? 350;
  const outcome = spec.outcome ?? 'right';
  const skipped = outcome === 'skipped' || outcome === 'timed_out';
  return {
    fact_row: row,
    fact_col: col,
    id: nextId++,
    outcome,
    response_ms: skipped ? think : think + keyMs * (keys - 1),
    first_key_ms: skipped ? null : think,
    key_presses: skipped ? 0 : keys,
    after_countdown: spec.afterCountdown ? 1 : 0,
    created_at: START - (spec.daysAgo ?? 1) * DAY,
  };
}

/** A Q10 row from a right attempt row. */
export function paceOf(r: FactAttemptRow): PaceRow {
  return {
    id: r.id,
    fact_row: r.fact_row,
    fact_col: r.fact_col,
    response_ms: r.response_ms,
    first_key_ms: r.first_key_ms,
    key_presses: r.key_presses,
    after_countdown: r.after_countdown,
  };
}

/**
 * A snapshot from attempt rows per operation, as Q9 (newest 10 per fact) and Q10 (newest 200
 * right answers) would return them.
 */
export function snapshotOf(rows: Partial<Record<Op, FactAttemptRow[]>>, startedAt = START): FactStatsSnapshot {
  const byOp: Partial<Record<Op, { facts: FactAttemptRow[]; pace: PaceRow[] }>> = {};
  for (const [op, list] of Object.entries(rows) as [Op, FactAttemptRow[]][]) {
    const byFact = new Map<string, FactAttemptRow[]>();
    for (const r of list) {
      const k = `${r.fact_row}:${r.fact_col}`;
      byFact.set(k, [...(byFact.get(k) ?? []), r]);
    }
    const facts = [...byFact.values()].flatMap((rs) => rs.sort((a, b) => b.id - a.id).slice(0, 10));
    const pace = list
      .filter((r) => r.outcome === 'right')
      .sort((a, b) => b.id - a.id)
      .slice(0, 200)
      .map(paceOf);
    byOp[op] = { facts, pace };
  }
  return { startedAt, byOp };
}

/** `n` right answers for every fact of an operation (a well-practised child). */
export function practised(op: Op, n: number, spec: RowSpec = {}): FactAttemptRow[] {
  const out: FactAttemptRow[] = [];
  for (let row = op === 'div' ? 1 : 0; row <= 12; row++) {
    for (let col = 0; col <= 12; col++) for (let k = 0; k < n; k++) out.push(attemptRow(op, row, col, spec));
  }
  return out;
}
