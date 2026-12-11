// Per-fact statistics for adaptive practice (PLAN §4.2, §4.7, §4.8). Pure functions from the
// raw Q9/Q10 rows of the snapshot: n, n_right and the median exactly as Q8 computes them, then
// the five-step time pipeline, E, T, S, p̂, the bucket, the map level and the last-seen time.
//
// The map level uses the shared familiarity bands (`../bands.ts`), which scale with the digits
// of the fact's answer (client decision 2026-12-11), so the selector's review interval and the
// fact map's shading always agree on a fact's level.
import { familiarityBands, familiarityLevel, type FamiliarityLevel } from '../bands';
import { makeFact } from '../facts';
import type { Op, Outcome } from '../game/types';
import type { AttemptTiming, FactAttemptRow, FactStatsSnapshot, PaceRow } from '../selector';
import { ADAPTIVE_PARAMS as P, type Bucket } from './params';
import { digitsOf } from './tiers';

// ------------------------------------------------------------------------------- Q8 parity

/** Median of a list (mean of the two middle values when even); null when empty. Q8's rule. */
export function median(xs: readonly number[]): number | null {
  if (xs.length === 0) return null;
  const a = xs.slice().sort((x, y) => x - y);
  const mid = a.length >> 1;
  return a.length % 2 === 1 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

export interface Q8Summary {
  readonly n: number;
  readonly nRight: number;
  /** Raw median response_ms of the right answers (the map's S19 shading input); null if none. */
  readonly medianMs: number | null;
}

/**
 * Q8 on one fact's Q9 rows: the newest 10 by id, n, the right count and the median raw
 * response time of the right ones. Rows may arrive in any order.
 */
export function q8Summary(rows: readonly Pick<FactAttemptRow, 'id' | 'outcome' | 'response_ms'>[]): Q8Summary {
  const last = rows
    .slice()
    .sort((x, y) => y.id - x.id)
    .slice(0, P.factWindow);
  const rights = last.filter((r) => r.outcome === 'right').map((r) => r.response_ms);
  return { n: last.length, nRight: rights.length, medianMs: median(rights) };
}

// ------------------------------------------------------------------------------- time pipeline

/** Per-operation baseline, frozen for the game (§4.8). */
export interface OpBaseline {
  /** P_op: the child's pace for this operation (ms). */
  readonly paceMs: number;
  /** Slow cut-off on t_adj (ms); null when there is not enough data for one. */
  readonly cutoffMs: number | null;
}

export interface Baselines {
  /** c: the child's median time per keystroke (ms), clamped. */
  readonly keystrokeMs: number;
  readonly byOp: Readonly<Partial<Record<Op, OpBaseline>>>;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Step 1: a right answer's time is valid if at least 400 ms and not first after a 3-2-1. */
export function isValidTime(responseMs: number, afterCountdown: boolean): boolean {
  return responseMs >= P.validFloorMs && !afterCountdown;
}

/**
 * Step 2: t_adj = rt − min(rt − first_key_ms, c × d), d the answer's digit count. Without a
 * first key (never for a right answer, which needs a digit) the time is unchanged.
 */
export function adjustedTime(responseMs: number, firstKeyMs: number | null, answer: number, keystrokeMs: number): number {
  if (firstKeyMs === null) return responseMs;
  return responseMs - Math.min(responseMs - firstKeyMs, keystrokeMs * digitsOf(answer));
}

/** Step 2: c over the newest 200 right answers (any chosen operation), or 350 ms before 20. */
export function keystrokeCost(rows: readonly PaceRow[]): number {
  const per = rows
    .slice()
    .sort((x, y) => y.id - x.id)
    .slice(0, P.paceWindow)
    .filter((r) => r.first_key_ms !== null && r.key_presses > 1)
    .map((r) => (r.response_ms - (r.first_key_ms as number)) / (r.key_presses - 1));
  if (per.length < P.baselineMin) return P.keystrokeDefaultMs;
  return clamp(median(per) as number, P.keystrokeMinMs, P.keystrokeMaxMs);
}

/**
 * Step 3: median + 3 × 1.4826 × MAD of ln t_adj, MAD floored at 0.1, returned in ms. Null with
 * fewer than 20 times: too few for a robust spread (then no time is cut).
 */
export function slowCutoff(times: readonly number[]): number | null {
  if (times.length < P.baselineMin) return null;
  const logs = times.map(Math.log);
  const med = median(logs) as number;
  const mad = Math.max(P.madFloor, median(logs.map((l) => Math.abs(l - med))) as number);
  return Math.exp(med + P.madK * P.madScale * mad);
}

const under = (cutoff: number | null) => (t: number) => cutoff === null || t <= cutoff;

function answerOf(op: Op, row: number, col: number): number {
  return makeFact(op, row, col).answer;
}

/**
 * Steps 2–4 for the chosen operations, from the Q10 rows. Per operation, the cut-off and pace
 * use its own valid times when it has 20 or more; otherwise all chosen operations pooled; with
 * fewer than 20 pooled, no cut-off and a 3 s pace.
 */
export function buildBaselines(snapshot: FactStatsSnapshot, ops: readonly Op[]): Baselines {
  const allRows: PaceRow[] = [];
  for (const op of ops) allRows.push(...(snapshot.byOp[op]?.pace ?? []));
  const keystrokeMs = keystrokeCost(allRows);

  const validByOp = new Map<Op, number[]>();
  const pooled: number[] = [];
  for (const op of ops) {
    const rows = (snapshot.byOp[op]?.pace ?? [])
      .slice()
      .sort((x, y) => y.id - x.id)
      .slice(0, P.paceWindow);
    const times = rows
      .filter((r) => isValidTime(r.response_ms, r.after_countdown === 1))
      .map((r) => adjustedTime(r.response_ms, r.first_key_ms, answerOf(op, r.fact_row, r.fact_col), keystrokeMs));
    validByOp.set(op, times);
    pooled.push(...times);
  }
  const pooledCut = slowCutoff(pooled);
  const pooledKept = pooled.filter(under(pooledCut));
  const pooledPace = pooledKept.length >= P.baselineMin ? (median(pooledKept) as number) : P.paceDefaultMs;

  const byOp: Partial<Record<Op, OpBaseline>> = {};
  for (const op of ops) {
    const times = validByOp.get(op) as number[];
    if (times.length >= P.baselineMin) {
      const cutoffMs = slowCutoff(times);
      const kept = times.filter(under(cutoffMs));
      byOp[op] = { paceMs: median(kept) as number, cutoffMs };
    } else {
      byOp[op] = { paceMs: pooledPace, cutoffMs: pooledCut };
    }
  }
  return { keystrokeMs, byOp };
}

// ------------------------------------------------------------------------------- per-fact stats

/** One attempt in a fact's last-10 ring (newest first). */
export interface RingEntry {
  /** 1 for wrong, skipped or timed out (§4.2 m_i). */
  readonly miss: 0 | 1;
  /** Raw response_ms (Q8's median input). */
  readonly rt: number;
  /** Valid t_adj for the time component, or null (miss, under 400 ms, after a 3-2-1, too slow). */
  readonly t: number | null;
}

export interface FactStat {
  readonly ring: readonly RingEntry[];
  readonly n: number;
  readonly nRight: number;
  readonly medianMs: number | null;
  /** Recency-weighted miss rate with the tier prior. */
  readonly E: number;
  /** Pace-normalised, typing-corrected time, 0–1. */
  readonly T: number;
  readonly S: number;
  /** p̂ = 1 − E. */
  readonly p: number;
  readonly bucket: Bucket;
  /** Map level when the map would shade the cell (§7.4 "known"); null otherwise. */
  readonly level: FamiliarityLevel | null;
  /** Wall-clock ms of the latest attempt (created_at), or the game start once seen in it. */
  readonly lastSeenAt: number | null;
}

/** What a fact needs to know about itself, besides its attempts. */
export interface FactInfo {
  readonly op: Op;
  readonly answer: number;
  readonly prior: number;
}

/** A ring entry from one attempt (snapshot row or live record). */
export function ringEntry(
  outcome: Outcome,
  responseMs: number,
  firstKeyMs: number | null,
  afterCountdown: boolean,
  answer: number,
  keystrokeMs: number,
  cutoffMs: number | null,
): RingEntry {
  if (outcome !== 'right') return { miss: 1, rt: responseMs, t: null };
  if (!isValidTime(responseMs, afterCountdown)) return { miss: 0, rt: responseMs, t: null };
  const t = adjustedTime(responseMs, firstKeyMs, answer, keystrokeMs);
  return { miss: 0, rt: responseMs, t: under(cutoffMs)(t) ? t : null };
}

/** E (§4.2): Σ λ^i m_i + α₀(1 − p_tier) over Σ λ^i + α₀. */
export function missComponent(ring: readonly RingEntry[], prior: number): number {
  let num = P.alpha0 * (1 - prior);
  let den = P.alpha0;
  let w = 1;
  for (const e of ring) {
    num += w * e.miss;
    den += w;
    w *= P.lambda;
  }
  return num / den;
}

/** T (§4.2 step 5): clamp(ln(median valid t ÷ P_op) ÷ ln 3, 0, 1); 0 with fewer than 2 times. */
export function timeComponent(ring: readonly RingEntry[], paceMs: number): number {
  const ts: number[] = [];
  for (const e of ring) if (e.t !== null) ts.push(e.t);
  if (ts.length < P.minValidTimes) return 0;
  const r = (median(ts) as number) / paceMs;
  return clamp(Math.log(r) / Math.log(P.fullSlowness), 0, 1);
}

/** The bucket table of §4.2: the map's status first, then S. */
export function bucketOf(n: number, nRight: number, S: number): Bucket {
  if (n === 0) return 'new';
  if (n < P.mapMinAttempts) return 'learning';
  if ((n - nRight) / n > P.unreliableAbove) return 'struggling';
  if (S >= P.strugglingFromS) return 'struggling';
  if (S >= P.learningFromS) return 'learning';
  return 'known';
}

/** Everything derived from a ring (newest first, at most 10). O(10). */
export function factStat(ring: readonly RingEntry[], info: FactInfo, paceMs: number, lastSeenAt: number | null): FactStat {
  let nRight = 0;
  const rights: number[] = [];
  for (const e of ring) {
    if (e.miss === 0) {
      nRight++;
      rights.push(e.rt);
    }
  }
  const n = ring.length;
  const medianMs = median(rights);
  const E = missComponent(ring, info.prior);
  const T = timeComponent(ring, paceMs);
  const S = P.wE * E + P.wT * T;
  const bucket = bucketOf(n, nRight, S);
  const mapKnown = n >= P.mapMinAttempts && (n - nRight) / n <= P.unreliableAbove;
  const level = mapKnown ? familiarityLevel(medianMs as number, familiarityBands(info.answer)) : null;
  return { ring, n, nRight, medianMs, E, T, S, p: 1 - E, bucket, level, lastSeenAt };
}

/** A fact's stats from its Q9 rows (any order). */
export function statFromRows(rows: readonly FactAttemptRow[], info: FactInfo, base: Baselines): FactStat {
  const op = base.byOp[info.op] as OpBaseline;
  const last = rows
    .slice()
    .sort((x, y) => y.id - x.id)
    .slice(0, P.factWindow);
  const ring = last.map((r) =>
    ringEntry(r.outcome, r.response_ms, r.first_key_ms, r.after_countdown === 1, info.answer, base.keystrokeMs, op.cutoffMs),
  );
  let lastSeenAt: number | null = null;
  for (const r of last) if (lastSeenAt === null || r.created_at > lastSeenAt) lastSeenAt = r.created_at;
  return factStat(ring, info, op.paceMs, lastSeenAt);
}

/** `record()`: one more attempt in the ring, everything recomputed in O(10) (§4.8). */
export function pushAttempt(s: FactStat, timing: AttemptTiming, info: FactInfo, base: Baselines, seenAt: number): FactStat {
  const op = base.byOp[info.op] as OpBaseline;
  const e = ringEntry(timing.outcome, timing.responseMs, timing.firstKeyMs, timing.afterCountdown, info.answer, base.keystrokeMs, op.cutoffMs);
  const ring = [e, ...s.ring].slice(0, P.factWindow);
  return factStat(ring, info, op.paceMs, seenAt);
}
