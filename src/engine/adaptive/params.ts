// Adaptive practice defaults (PLAN §4.2, §4.3 "Default parameters", §4.5, §4.7). One constant
// table: any change here changes the selector's defaults and must bump RULES_VERSION (§4.6, A29).
// Familiarity band thresholds are NOT here: they come from the shared `../bands.ts` helper
// (client decision 2026-12-11, §16.2 Q6), so the selector and the fact map always agree.
import type { Focus } from '../game/types';

/** Buckets of §4.2, in the order shares are listed in §4.5. */
export type Bucket = 'struggling' | 'learning' | 'known' | 'new';
export const BUCKETS: readonly Bucket[] = ['struggling', 'learning', 'known', 'new'];

/** Per-level settings (§4.5). */
export interface LevelParams {
  /** Target success (right ÷ scored). */
  readonly target: number;
  /** Inclusive success band [low, high]. */
  readonly band: readonly [number, number];
  /** Base mix: struggling / learning / known / new (§4.5). */
  readonly shares: Readonly<Record<Bucket, number>>;
  /** At most this many hard problems in any 5 in a row (§4.4). */
  readonly hardCap: number;
}

export type AdaptiveFocus = Exclude<Focus, 'off'>;

export const ADAPTIVE_PARAMS = Object.freeze({
  // §4.2 struggle score
  /** Miss weighting λ. */
  lambda: 0.8,
  /** Prior α₀ (pseudo-attempts at the tier prior). */
  alpha0: 1,
  /** S = wE × E + wT × T. */
  wE: 0.6,
  wT: 0.4,
  /** A fact is hard when p̂ is below this. */
  hardBelow: 0.7,
  /** Right answers under this many ms leave the time statistics. */
  validFloorMs: 400,
  /** Slow cut-off: median + k × 1.4826 × MAD of ln t_adj, MAD floored. */
  madK: 3,
  madScale: 1.4826,
  madFloor: 0.1,
  /** T = 1 at this many times the child's own pace. */
  fullSlowness: 3,
  /** Keystroke cost c before `baselineMin` answers exist, and its clamp. */
  keystrokeDefaultMs: 350,
  keystrokeMinMs: 150,
  keystrokeMaxMs: 1000,
  /** Pace before `baselineMin` valid answers exist. */
  paceDefaultMs: 3000,
  /** Answers needed before the child's own c, pace and cut-off take over (§4.2, §4.7). */
  baselineMin: 20,
  /** Q10 window. */
  paceWindow: 200,
  /** Q8/Q9 window. */
  factWindow: 10,
  /** With fewer valid times than this, T = 0 and E carries the score. */
  minValidTimes: 2,
  /** Map rules (§7.4): fewer than 3 attempts is "not tried"; more than 20% missed is unreliable. */
  mapMinAttempts: 3,
  unreliableAbove: 0.2,
  /** Bucket edges on S for known facts (§4.2). */
  learningFromS: 0.25,
  strugglingFromS: 0.5,
  // §4.3 selection
  repeatWindow: 5,
  twinGap: 2,
  retryAfter: 6,
  maxRetriesPerFact: 2,
  confidenceAfterMisses: 2,
  confidenceRun: 3,
  warmupStart: 3,
  warmupAfterResume: 1,
  rehearsalAfter: [6, 13] as readonly number[],
  /** Controller m. */
  mMin: 0.25,
  mMax: 2,
  mDown: 0.8,
  mUp: 1.25,
  mDrift: 0.1,
  /** Rolling success window for the live controller. */
  rollingWindow: 10,
  /** Known never takes less than this share. */
  knownMinShare: 0.2,
  /**
   * Known floor over forced picks (§4.3 "Bucket shares"; proposed with RULES_VERSION 2, needs the
   * developer's decision): while fewer than knownMinShare of the last this many problems were
   * known facts and a known fact passes every constraint, the new bucket is not drawn, so a run
   * of introductions and their forced rehearsals cannot push known facts under the floor.
   */
  knownFloorWindow: 10,
  /** Weights within a bucket (§4.3). */
  weightBase: 0.5,
  weightDaysCap: 2,
  knownWeightBase: 0.2,
  knownWeightCap: 3,
  /** Review interval I by map level 1–5, in days (§4.3). */
  reviewDays: [1, 2, 4, 8, 16] as readonly number[],
  /**
   * Coverage floor (§4.7): 2 new facts per game that reaches problem 15. Only real introductions
   * count: an unseen fact first shown by any pick but warm-up or confidence (developer decision
   * 2026-12-13, RULES_VERSION 2).
   */
  coverageMinNew: 2,
  coverageFromSeq: 15,
  /**
   * Paused introduction (§4.3 "Default parameters", §4.4 "Live band"; developer decision
   * 2026-12-13, RULES_VERSION 2): while new facts are paused and no fact passes every constraint,
   * one frontier fact of the least-picked chosen operation is shown instead of relaxing the hard
   * cap, at most once in any this many problems in a row.
   */
  pausedIntroWindow: 5,
  // §4.7 tier priors p_tier, tiers 1–5
  tierPrior: [0.9, 0.85, 0.75, 0.65, 0.55] as readonly number[],
  // §4.5 levels
  levels: {
    gentle: {
      target: 0.85,
      band: [0.8, 0.9],
      shares: { struggling: 0.2, learning: 0.25, known: 0.45, new: 0.1 },
      hardCap: 2,
    },
    strong: {
      target: 0.8,
      band: [0.75, 0.85],
      shares: { struggling: 0.3, learning: 0.25, known: 0.35, new: 0.1 },
      hardCap: 3,
    },
  } as Readonly<Record<AdaptiveFocus, LevelParams>>,
});

export type AdaptiveParams = typeof ADAPTIVE_PARAMS;

/** Milliseconds per day, for spacing (§4.8: wall clock injected once, at game creation). */
export const DAY_MS = 86_400_000;
