// The adaptive selector for Practice focus Gentle and Strong (PLAN §4.3, §4.4, §4.7, §4.8, A25–A28).
// It implements the C2 `Selector` purely: every method takes plain-data state and returns a new
// one, so GameState stays serialisable and a game replays from (config, seed, snapshot, events).
//
// Before each problem it fills forced slots first (warm-up, confidence run, due retries and
// rehearsals), then the coverage floor, then draws a bucket by share and a fact within it by
// weight, under the constraints (repeat window, twins and inverses, hard cap and momentum),
// relaxed in order when nothing is left. While new facts are paused and nothing passes every
// constraint, a rate-limited paused introduction comes before any relaxing (developer decision
// 2026-12-13, RULES_VERSION 2). The new bucket also waits while known facts fell under their
// floor over the last 10 problems, forced slots included (RULES_VERSION 2). Draws use the
// 'child' stream only.
import { AppError } from '@/errors/codes';

import { OPS_ORDER, factId, makeFact, poolFor } from '../facts';
import type { FactId, Op, PickReason } from '../game/types';
import type { RngState } from '../ports';
import { intBelow, uniform } from '../rng';
import type { AttemptTiming, FactAttemptRow, PickContext, Selector, SelectorInit } from '../selector';
import { controllerStep, effectiveShares, initialM, rollingSuccess } from './controller';
import { buildBaselines, pushAttempt, statFromRows, type Baselines, type FactInfo, type FactStat } from './factStats';
import { ADAPTIVE_PARAMS as P, BUCKETS, DAY_MS, type AdaptiveFocus, type Bucket, type LevelParams } from './params';
import { familyKey, tierOf, tierPrior, type Tier } from './tiers';

// ------------------------------------------------------------------------------- static pool data

export interface PoolFact extends FactInfo {
  readonly id: FactId;
  readonly tier: Tier;
  readonly family: number;
}

export interface PoolInfo {
  readonly pool: readonly FactId[];
  readonly facts: readonly PoolFact[];
  readonly index: ReadonlyMap<FactId, number>;
  /** Chosen operations in canonical order. */
  readonly ops: readonly Op[];
}

const POOLS = new Map<string, PoolInfo>();

/** The pool and its static per-fact data for a set of operations (memoised; pure). */
export function poolInfo(ops: readonly Op[]): PoolInfo {
  const canon = OPS_ORDER.filter((o) => ops.includes(o));
  const key = canon.join('+');
  const hit = POOLS.get(key);
  if (hit) return hit;
  const pool = poolFor(canon);
  const facts = pool.map((id): PoolFact => {
    const [op, row, col] = id.split(':') as [Op, string, string];
    const f = makeFact(op, Number(row), Number(col));
    const tier = tierOf(f);
    return { id, op, answer: f.answer, tier, prior: tierPrior(tier), family: familyKey(f) };
  });
  const info: PoolInfo = { pool, facts, index: new Map(pool.map((id, i) => [id, i])), ops: canon };
  POOLS.set(key, info);
  return info;
}

// ------------------------------------------------------------------------------- state

export interface QueueEntry {
  /** Pool index. */
  readonly i: number;
  /** The seq at which it is due. */
  readonly due: number;
  readonly kind: 'retry' | 'rehearsal';
}

export interface RecentPick {
  readonly i: number;
  readonly family: number;
  readonly hard: boolean;
  /** A paused introduction (§4.4 "Live band", developer decision 2026-12-13). */
  readonly intro: boolean;
  /** The fact was in bucket "known" when picked (known floor over forced picks, §4.3). */
  readonly known: boolean;
}

/** What `void` restores: the selector as it was before the voided pick (§4.3 "Pause"). */
export interface PickUndo {
  readonly fact: FactId;
  readonly warmupLeft: number;
  readonly confidenceLeft: number;
  readonly queue: readonly QueueEntry[];
  readonly recent: readonly RecentPick[];
  readonly shown: readonly number[];
  readonly newShown: number;
}

export interface AdaptiveState {
  readonly focus: AdaptiveFocus;
  /** Sprint and Versus: never two hard problems in a row (§4.4). */
  readonly momentum: boolean;
  readonly ops: readonly Op[];
  /** `game.started_at`: the one wall-clock input, for spacing (§4.8). */
  readonly startedAt: number;
  /** Keystroke cost, pace and cut-off: frozen for the game (§4.8). */
  readonly baselines: Baselines;
  /** Per pool index. */
  readonly stats: readonly FactStat[];
  /** `baseWeight` per pool index, kept in step with `stats`. */
  readonly baseW: readonly number[];
  /** Controller: game-start and live hard-share factor. */
  readonly m0: number;
  readonly m: number;
  readonly newPaused: boolean;
  readonly warmupLeft: number;
  readonly confidenceLeft: number;
  readonly missRun: number;
  /** Scored problems so far: the next record is seq `scored + 1`. */
  readonly scored: number;
  /**
   * Real introductions this game, for the coverage floor (§4.7): unseen facts (n = 0) shown by
   * any pick but warm-up or confidence (developer decision 2026-12-13).
   */
  readonly newShown: number;
  /** Due retries and rehearsals, in insertion order. */
  readonly queue: readonly QueueEntry[];
  /** Retries added per pool index this game. */
  readonly retries: Readonly<Record<string, number>>;
  /** The last picks shown, newest last (at most the repeat window or the paused-introduction window). */
  readonly recent: readonly RecentPick[];
  /** Showings this game per pool index. */
  readonly shown: readonly number[];
  /** Scored results this game, newest last, 1 = right (the last 10 are kept). */
  readonly results: readonly (0 | 1)[];
  readonly undo: PickUndo | null;
}

const level = (s: Pick<AdaptiveState, 'focus'>): LevelParams => P.levels[s.focus];

/** Picks kept in `recent`: enough for the repeat, paused-introduction and known-floor windows. */
const RECENT_KEEP = Math.max(P.repeatWindow, P.pausedIntroWindow, P.knownFloorWindow);

// ------------------------------------------------------------------------------- derived helpers

/** Days since a fact was last seen, at game start; 0 once seen in this game (§4.3, §4.8). */
export function daysSince(startedAt: number, st: FactStat): number {
  if (st.lastSeenAt === null) return 0;
  return Math.max(0, (startedAt - st.lastSeenAt) / DAY_MS);
}

/**
 * A fact's weight within its bucket before the in-game halving (§4.3). Struggling and learning:
 * (0.5 + S) × (1 + min(days since last seen, 2)). Known: 0.2 + min(days ÷ I, 3) with the review
 * interval I = 2^(level − 1) days. New facts weigh by the frontier instead (0 here).
 */
export function baseWeight(startedAt: number, st: FactStat): number {
  if (st.bucket === 'new') return 0;
  if (st.bucket === 'known') {
    const interval = P.reviewDays[(st.level as number) - 1];
    return P.knownWeightBase + Math.min(daysSince(startedAt, st) / interval, P.knownWeightCap);
  }
  return (P.weightBase + st.S) * (1 + Math.min(daysSince(startedAt, st), P.weightDaysCap));
}

/** The introduction frontier (§4.7): per operation, the lowest tier that still has unseen facts. */
export function frontierTiers(s: AdaptiveState, pi: PoolInfo): { tier: Partial<Record<Op, number>>; count: Partial<Record<Op, number>> } {
  const tier: Partial<Record<Op, number>> = {};
  const count: Partial<Record<Op, number>> = {};
  for (let i = 0; i < pi.facts.length; i++) {
    if (s.stats[i].n !== 0) continue;
    const f = pi.facts[i];
    const t = tier[f.op];
    if (t === undefined || f.tier < t) {
      tier[f.op] = f.tier;
      count[f.op] = 1;
    } else if (f.tier === t) count[f.op] = (count[f.op] as number) + 1;
  }
  return { tier, count };
}

const isFrontier = (s: AdaptiveState, pi: PoolInfo, i: number, tier: Partial<Record<Op, number>>) =>
  s.stats[i].n === 0 && tier[pi.facts[i].op] === pi.facts[i].tier;

const isHard = (st: FactStat) => st.p < P.hardBelow;

const HALF = Array.from({ length: 64 }, (_, k) => Math.pow(0.5, k));

/** Weight within a bucket (§4.3), halved for each earlier showing in this game. */
export function weightOf(s: AdaptiveState, pi: PoolInfo, i: number, b: Bucket, frontierCount: Partial<Record<Op, number>>): number {
  const w = b === 'new' ? 1 / (frontierCount[pi.facts[i].op] as number) : s.baseW[i];
  const k = s.shown[i];
  return k === 0 ? w : w * (k < HALF.length ? HALF[k] : 0);
}

/**
 * Constraint levels (§4.3): 0 = all; 1 = hard cap relaxed; 2 = twins relaxed too; 3 = only
 * never an immediate repeat.
 */
type Relax = 0 | 1 | 2 | 3;

function makeOk(s: AdaptiveState, pi: PoolInfo) {
  const recent = s.recent;
  const last = recent.length > 0 ? recent[recent.length - 1] : null;
  const repeatFrom = Math.max(0, recent.length - P.repeatWindow);
  const twinFrom = Math.max(0, recent.length - P.twinGap);
  const hardFrom = Math.max(0, recent.length - (P.repeatWindow - 1));
  let hardRecent = 0;
  for (let k = hardFrom; k < recent.length; k++) if (recent[k].hard) hardRecent++;
  const cap = level(s).hardCap;
  return (i: number, relax: Relax): boolean => {
    if (last !== null && last.i === i) return false;
    if (relax >= 3) return true;
    for (let k = repeatFrom; k < recent.length; k++) if (recent[k].i === i) return false;
    if (relax >= 2) return true;
    const fam = pi.facts[i].family;
    for (let k = twinFrom; k < recent.length; k++) if (recent[k].family === fam) return false;
    if (relax >= 1) return true;
    if (!isHard(s.stats[i])) return true;
    if (hardRecent + 1 > cap) return false;
    return !(s.momentum && last !== null && last.hard);
  };
}

type Ok = ReturnType<typeof makeOk>;

/** Best by p̂ (high), then T (low), then raw median (low); exact ties drawn at random. */
function bestOf(s: AdaptiveState, cands: number[], rng: RngState): { i: number; rng: RngState } {
  let best: number[] = [];
  let bp = -Infinity;
  let bt = Infinity;
  let bm = Infinity;
  for (const i of cands) {
    const st = s.stats[i];
    const med = st.medianMs ?? Infinity;
    const better = st.p > bp || (st.p === bp && (st.T < bt || (st.T === bt && med < bm)));
    const same = st.p === bp && st.T === bt && med === bm;
    if (better) {
      best = [i];
      bp = st.p;
      bt = st.T;
      bm = med;
    } else if (same) best.push(i);
  }
  if (best.length === 1) return { i: best[0], rng };
  const d = intBelow(rng, best.length);
  return { i: best[d.value], rng: d.state };
}

/**
 * `easiest` (§4.3): the known fact with the highest p̂, then the fastest; with no known facts,
 * the easiest learning or tier-1 fact. Constraints relax in order before falling back to any fact.
 */
export function easiest(s: AdaptiveState, pi: PoolInfo, ok: Ok, rng: RngState): { i: number; rng: RngState } {
  const tiersOf: ((i: number) => boolean)[] = [
    (i) => s.stats[i].bucket === 'known',
    (i) => s.stats[i].bucket === 'learning' || (pi.facts[i].tier === 1 && s.stats[i].bucket !== 'struggling'),
  ];
  for (const relax of [0, 1, 2, 3] as const) {
    for (const accept of tiersOf) {
      const cands: number[] = [];
      for (let i = 0; i < pi.facts.length; i++) if (accept(i) && ok(i, relax)) cands.push(i);
      if (cands.length > 0) return bestOf(s, cands, rng);
    }
  }
  for (const relax of [0, 1, 2, 3] as const) {
    const cands: number[] = [];
    for (let i = 0; i < pi.facts.length; i++) if (ok(i, relax)) cands.push(i);
    if (cands.length > 0) return bestOf(s, cands, rng);
  }
  /* istanbul ignore next -- a pool always has at least 156 facts */
  throw new AppError('ASSERTION_FAILED');
}

/**
 * A frontier fact (§4.7) for the coverage floor and for paused introductions: from the chosen
 * operation with the fewest picks so far this game (ties drawn at random), then one of its
 * frontier facts at random (frontier facts weigh equally, §4.3). The repeat window and twins
 * always hold; only the hard cap may relax. Null if no frontier fact fits (developer decision
 * 2026-12-13: interleaving by picks, so every chosen operation gets its easiest new facts).
 */
function frontierPick(s: AdaptiveState, pi: PoolInfo, ok: Ok, rng: RngState): { i: number; rng: RngState } | null {
  const { tier } = frontierTiers(s, pi);
  const picks = new Map<Op, number>(pi.ops.map((o) => [o, 0]));
  for (let i = 0; i < pi.facts.length; i++) if (s.shown[i] > 0) picks.set(pi.facts[i].op, (picks.get(pi.facts[i].op) as number) + s.shown[i]);
  for (const relax of [0, 1] as const) {
    const byOp = new Map<Op, number[]>();
    for (let i = 0; i < pi.facts.length; i++) {
      if (!isFrontier(s, pi, i, tier) || !ok(i, relax)) continue;
      const op = pi.facts[i].op;
      const list = byOp.get(op);
      if (list) list.push(i);
      else byOp.set(op, [i]);
    }
    if (byOp.size === 0) continue;
    let fewest = Infinity;
    let ops: Op[] = [];
    for (const op of pi.ops) {
      if (!byOp.has(op)) continue;
      const n = picks.get(op) as number;
      if (n < fewest) {
        fewest = n;
        ops = [op];
      } else if (n === fewest) ops.push(op);
    }
    let r = rng;
    let op = ops[0];
    if (ops.length > 1) {
      const d = intBelow(r, ops.length);
      op = ops[d.value];
      r = d.state;
    }
    const cands = byOp.get(op) as number[];
    const d = intBelow(r, cands.length);
    return { i: cands[d.value], rng: d.state };
  }
  return null;
}

/**
 * Known floor over forced picks (§4.3): fewer than `knownMinShare` of the last
 * `knownFloorWindow` problems were known facts (forced slots included). Needs a full window.
 */
function knownBelowFloor(s: AdaptiveState): boolean {
  if (s.recent.length < P.knownFloorWindow) return false;
  let known = 0;
  for (let k = s.recent.length - P.knownFloorWindow; k < s.recent.length; k++) if (s.recent[k].known) known++;
  return known < P.knownMinShare * P.knownFloorWindow;
}

/** No paused introduction among the last `pausedIntroWindow − 1` problems (§4.4). */
function introAllowed(s: AdaptiveState): boolean {
  for (let k = Math.max(0, s.recent.length - (P.pausedIntroWindow - 1)); k < s.recent.length; k++) if (s.recent[k].intro) return false;
  return true;
}

function bucketFor(s: AdaptiveState, pi: PoolInfo, i: number, tier: Partial<Record<Op, number>>): Bucket | null {
  const b = s.stats[i].bucket;
  if (b !== 'new') return b;
  if (s.newPaused || !isFrontier(s, pi, i, tier)) return null;
  return 'new';
}

/** The fact where the running weight passes `target`, over the facts that `fits`. */
function walk(n: number, fits: (i: number) => boolean, weight: (i: number) => number, target: number): number {
  let acc = 0;
  let lastFit = -1;
  for (let i = 0; i < n; i++) {
    if (!fits(i)) continue;
    acc += weight(i);
    lastFit = i;
    if (acc > target) return i;
  }
  return lastFit; // rounding at the very top of the range
}

/**
 * Bucket by share, then fact by weight (§4.3), relaxing constraints when nothing fits. While new
 * facts are paused and nothing passes every constraint, a paused introduction comes first when
 * the rate limit allows it (§4.4 "Live band", developer decision 2026-12-13); otherwise the
 * ladder relaxes as before.
 */
function bucketPick(s: AdaptiveState, pi: PoolInfo, ok: Ok, rng: RngState): { i: number; reason: Bucket; intro: boolean; rng: RngState } {
  const { tier, count } = frontierTiers(s, pi);
  const n = pi.facts.length;
  const bucketIdx: Bucket[] = BUCKETS.slice();
  const which = new Int8Array(n);
  const weights = new Float64Array(n);
  for (const relax of [0, 1, 2, 3] as const) {
    const totals = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      which[i] = -1;
      const b = bucketFor(s, pi, i, tier);
      if (b === null || !ok(i, relax)) continue;
      const k = bucketIdx.indexOf(b);
      const w = weightOf(s, pi, i, b, count);
      which[i] = k;
      weights[i] = w;
      totals[k] += w;
    }
    const nonEmpty = { struggling: totals[0] > 0, learning: totals[1] > 0, known: totals[2] > 0, new: totals[3] > 0 };
    // Known floor over forced picks: with known facts under the floor lately and one available,
    // the new bucket waits (its share goes to the others in proportion).
    if (relax === 0 && nonEmpty.known && nonEmpty.new && knownBelowFloor(s)) nonEmpty.new = false;
    if (!BUCKETS.some((b) => nonEmpty[b])) {
      if (relax === 0 && s.newPaused && introAllowed(s)) {
        const f = frontierPick(s, pi, ok, rng);
        if (f !== null) return { i: f.i, reason: 'new', intro: true, rng: f.rng };
      }
      continue;
    }
    const shares = effectiveShares(level(s).shares, s.m, nonEmpty);
    const u1 = uniform(rng);
    let acc = 0;
    let k = -1;
    for (let j = 0; j < BUCKETS.length; j++) {
      if (!nonEmpty[BUCKETS[j]]) continue;
      k = j; // the last non-empty bucket absorbs rounding at the top
      acc += shares[BUCKETS[j]];
      if (u1.value < acc) break;
    }
    const u2 = uniform(u1.state);
    const i = walk(n, (j) => which[j] === k, (j) => weights[j], u2.value * totals[k]);
    return { i, reason: BUCKETS[k], intro: false, rng: u2.state };
  }
  // Every fact is new and new facts are paused (or every non-frontier fact is blocked): fall
  // back to the easiest fact, so a pick always exists.
  const e = easiest(s, pi, ok, rng);
  return { i: e.i, reason: s.stats[e.i].bucket, intro: false, rng: e.rng };
}

function meanPByBucket(s: AdaptiveState, pi: PoolInfo): Record<Bucket, number | null> {
  const { tier } = frontierTiers(s, pi);
  const sum: Record<Bucket, number> = { struggling: 0, learning: 0, known: 0, new: 0 };
  const n: Record<Bucket, number> = { struggling: 0, learning: 0, known: 0, new: 0 };
  for (let i = 0; i < pi.facts.length; i++) {
    const b = bucketFor(s, pi, i, tier);
    if (b === null) continue;
    sum[b] += s.stats[i].p;
    n[b]++;
  }
  const out: Record<Bucket, number | null> = { struggling: null, learning: null, known: null, new: null };
  for (const b of BUCKETS) out[b] = n[b] > 0 ? sum[b] / n[b] : null;
  return out;
}

function bump(xs: readonly number[], i: number): number[] {
  const out = xs.slice();
  out[i]++;
  return out;
}

function addToQueue(q: readonly QueueEntry[], e: QueueEntry): readonly QueueEntry[] {
  const k = q.findIndex((x) => x.i === e.i && x.due === e.due);
  if (k < 0) return [...q, e];
  if (q[k].kind === 'retry' || e.kind !== 'retry') return q; // merged (§4.3)
  return q.map((x, j) => (j === k ? e : x));
}

/** Builds the initial state; exported for tests and the simulated-learner suite. */
export function initAdaptive(init: SelectorInit): AdaptiveState {
  const { config, stats: snapshot } = init;
  if (config.focus === 'off') throw new AppError('ASSERTION_FAILED');
  const pi = poolInfo(config.ops);
  const baselines = buildBaselines(snapshot, pi.ops);
  const rows: FactAttemptRow[][] = pi.facts.map(() => []);
  for (const op of pi.ops) {
    for (const r of snapshot.byOp[op]?.facts ?? []) {
      if (op === 'div' && r.fact_row === 0) continue;
      const i = pi.index.get(factId({ op, row: r.fact_row, col: r.fact_col }));
      if (i !== undefined) rows[i].push(r);
    }
  }
  const stats = pi.facts.map((f, i) => statFromRows(rows[i], f, baselines));
  const s0: AdaptiveState = {
    focus: config.focus,
    momentum: config.mode !== 'countdown',
    ops: pi.ops,
    startedAt: snapshot.startedAt,
    baselines,
    stats,
    baseW: stats.map((st) => baseWeight(snapshot.startedAt, st)),
    m0: 1,
    m: 1,
    newPaused: false,
    warmupLeft: P.warmupStart,
    confidenceLeft: 0,
    missRun: 0,
    scored: 0,
    newShown: 0,
    queue: [],
    retries: {},
    recent: [],
    shown: stats.map(() => 0),
    results: [],
    undo: null,
  };
  const m0 = initialM(level(s0), meanPByBucket(s0, pi));
  return { ...s0, m0, m: m0 };
}

/** The adaptive `Selector` (C2) for focus Gentle and Strong. */
export const adaptiveSelector: Selector<AdaptiveState> = {
  kind: 'adaptive',

  init(input: SelectorInit) {
    return { state: initAdaptive(input), rng: input.rng };
  },

  pick(s: AdaptiveState, ctx: PickContext, rng: RngState) {
    const pi = poolInfo(s.ops);
    const ok = makeOk(s, pi);
    let warmupLeft = s.warmupLeft;
    if (ctx.afterCountdown && ctx.seq > 1) warmupLeft = Math.max(warmupLeft, P.warmupAfterResume);
    let confidenceLeft = s.confidenceLeft;
    let queue = s.queue;
    let i: number;
    let reason: PickReason;
    let intro = false;
    let r = rng;

    if (warmupLeft > 0) {
      ({ i, rng: r } = easiest(s, pi, ok, r));
      reason = 'warmup';
      warmupLeft--;
    } else if (confidenceLeft > 0) {
      ({ i, rng: r } = easiest(s, pi, ok, r));
      reason = 'confidence';
      confidenceLeft--;
    } else {
      const k = queue.findIndex((e) => e.due <= ctx.seq && ok(e.i, 0));
      const cover =
        k < 0 && ctx.seq >= P.coverageFromSeq && s.newShown < P.coverageMinNew ? frontierPick(s, pi, ok, r) : null;
      if (k >= 0) {
        i = queue[k].i;
        reason = queue[k].kind;
        queue = queue.filter((_, j) => j !== k);
      } else if (cover !== null) {
        ({ i, rng: r } = cover);
        reason = 'new';
      } else {
        const b = bucketPick(s, pi, ok, r);
        ({ i, rng: r, intro } = b);
        reason = b.reason;
      }
    }

    const st = s.stats[i];
    const fact = pi.pool[i];
    const recent = [...s.recent, { i, family: pi.facts[i].family, hard: isHard(st), intro, known: st.bucket === 'known' }].slice(-RECENT_KEEP);
    const undo: PickUndo = {
      fact,
      warmupLeft: s.warmupLeft,
      confidenceLeft: s.confidenceLeft,
      queue: s.queue,
      recent: s.recent,
      shown: s.shown,
      newShown: s.newShown,
    };
    return {
      pick: { fact, reason },
      state: {
        ...s,
        warmupLeft,
        confidenceLeft,
        queue,
        recent,
        shown: bump(s.shown, i),
        newShown: s.newShown + (st.n === 0 && reason !== 'warmup' && reason !== 'confidence' ? 1 : 0),
        undo,
      },
      rng: r,
    };
  },

  record(s: AdaptiveState, fact: FactId, timing: AttemptTiming) {
    const pi = poolInfo(s.ops);
    const i = pi.index.get(fact);
    if (i === undefined) throw new AppError('ASSERTION_FAILED');
    const seq = s.scored + 1;
    const before = s.stats[i];
    const wasNew = before.n === 0;
    const stats = s.stats.slice();
    stats[i] = pushAttempt(before, timing, pi.facts[i], s.baselines, s.startedAt);
    const baseW = s.baseW.slice();
    baseW[i] = baseWeight(s.startedAt, stats[i]);

    const miss = timing.outcome !== 'right';
    const missRun = miss ? s.missRun + 1 : 0;
    let queue = s.queue;
    let retries = s.retries;
    const used = s.retries[i] ?? 0;
    if (miss && used < P.maxRetriesPerFact) {
      queue = addToQueue(queue, { i, due: seq + P.retryAfter, kind: 'retry' });
      retries = { ...retries, [i]: used + 1 };
    }
    if (wasNew) for (const d of P.rehearsalAfter) queue = addToQueue(queue, { i, due: seq + d, kind: 'rehearsal' });
    const confidenceLeft = missRun === P.confidenceAfterMisses ? P.confidenceRun : s.confidenceLeft;

    const results = [...s.results, (miss ? 0 : 1) as 0 | 1].slice(-P.rollingWindow);
    const lv = level(s);
    const c = controllerStep(s.m, s.m0, rollingSuccess(results, lv.target), lv.band);

    return {
      ...s,
      stats,
      baseW,
      missRun,
      queue,
      retries,
      confidenceLeft,
      results,
      m: c.m,
      newPaused: c.newPaused,
      scored: seq,
      undo: null,
    };
  },

  void(s: AdaptiveState, fact: FactId, rng: RngState) {
    const u = s.undo;
    if (u === null || u.fact !== fact) return { state: s, rng };
    return {
      state: {
        ...s,
        warmupLeft: u.warmupLeft,
        confidenceLeft: u.confidenceLeft,
        queue: u.queue,
        recent: u.recent,
        shown: u.shown,
        newShown: u.newShown,
        undo: null,
      },
      rng,
    };
  },
};
