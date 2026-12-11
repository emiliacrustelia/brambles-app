// The success controller and bucket shares (PLAN §4.3 "Bucket shares", "Game start",
// "Live controller"; §4.4 "Live band"; §4.5 levels). Pure functions.
import { ADAPTIVE_PARAMS as P, BUCKETS, type Bucket, type LevelParams } from './params';

const EPS = 1e-9;

export type Shares = Readonly<Record<Bucket, number>>;
export type BucketFlags = Readonly<Record<Bucket, boolean>>;

/**
 * §4.3: struggling and new × m, learning unchanged, known takes the rest but never under 20%
 * (the other three scale down together when they would leave less). Then an empty bucket's share
 * goes to the others in proportion. All zero when every bucket is empty.
 */
export function effectiveShares(base: Shares, m: number, nonEmpty: BucketFlags): Shares {
  let struggling = base.struggling * m;
  let fresh = base.new * m;
  let learning = base.learning;
  const others = struggling + fresh + learning;
  const maxOthers = 1 - P.knownMinShare;
  if (others > maxOthers) {
    const k = maxOthers / others;
    struggling *= k;
    fresh *= k;
    learning *= k;
  }
  const raw: Record<Bucket, number> = { struggling, learning, known: 1 - (struggling + fresh + learning), new: fresh };
  let total = 0;
  for (const b of BUCKETS) {
    if (!nonEmpty[b]) raw[b] = 0;
    total += raw[b];
  }
  for (const b of BUCKETS) raw[b] = total > 0 ? raw[b] / total : 0;
  return raw;
}

/** Σ share × mean p̂ over the non-empty buckets. */
export function expectedSuccess(base: Shares, m: number, meanP: Readonly<Record<Bucket, number | null>>): number {
  const flags = { struggling: false, learning: false, known: false, new: false };
  for (const b of BUCKETS) flags[b] = meanP[b] !== null;
  const sh = effectiveShares(base, m, flags);
  let e = 0;
  for (const b of BUCKETS) e += sh[b] * (meanP[b] ?? 0);
  return e;
}

/**
 * Game start (§4.3): m such that the expected success equals the target, clamped to 0.25–2.
 * Expected success falls as m rises when hard buckets have the lower p̂, so bisection; when it
 * cannot reach the target inside the range the end nearer to it is used.
 */
export function initialM(level: LevelParams, meanP: Readonly<Record<Bucket, number | null>>): number {
  const f = (m: number) => expectedSuccess(level.shares, m, meanP) - level.target;
  const lo0 = f(P.mMin);
  const hi0 = f(P.mMax);
  // Both ends on one side of the target: the end whose expected success is nearer to it (a flat
  // mix, e.g. only new facts, goes to 2 when it is easy enough and to 0.25 when it is not).
  if (lo0 >= 0 && hi0 >= 0) return hi0 <= lo0 ? P.mMax : P.mMin;
  if (lo0 <= 0 && hi0 <= 0) return lo0 >= hi0 ? P.mMin : P.mMax;
  let lo: number = P.mMin;
  let hi: number = P.mMax;
  const rising = lo0 < 0;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const v = f(mid);
    if (v > 0 === rising) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

/**
 * s: success over the last 10 scored problems, padded with target-rate results while fewer
 * than 10 have been scored (§4.3). `results` is newest last, 1 = right.
 */
export function rollingSuccess(results: readonly (0 | 1)[], target: number): number {
  const last = results.slice(-P.rollingWindow);
  let right = 0;
  for (const r of last) right += r;
  return (right + target * (P.rollingWindow - last.length)) / P.rollingWindow;
}

export interface ControllerResult {
  readonly m: number;
  /** New facts pause while success is below the band (§4.4). */
  readonly newPaused: boolean;
}

/**
 * The live controller (§4.3): below the band m ← max(0.25, 0.8m) and new facts pause; above it
 * m ← min(2, 1.25m); inside it (edges included) m moves 10% back toward m0.
 */
export function controllerStep(m: number, m0: number, s: number, band: readonly [number, number]): ControllerResult {
  if (s < band[0] - EPS) return { m: Math.max(P.mMin, P.mDown * m), newPaused: true };
  if (s > band[1] + EPS) return { m: Math.min(P.mMax, P.mUp * m), newPaused: false };
  return { m: m + P.mDrift * (m0 - m), newPaused: false };
}
