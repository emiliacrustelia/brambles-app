// Simulated learner for the adaptive-practice Monte Carlo suite (PLAN §4.9). Plays one Sprint a
// day against the real selectors (the bag on Off, the adaptive selector on Gentle and Strong),
// with an in-memory "database" that answers Q9 and Q10 exactly like the SQL, so each game gets
// the same snapshot the app would build.
//
// Child model (§4.9): each fact has a skill θ in log-odds, P(right) = 1 / (1 + e^−θ). Thinking
// time is 1.2 s × e^(−0.4θ) × log-normal noise (σ = 0.3); each keystroke (the answer's digits and
// ✓) adds 350 ms, so first_key_ms = thinking + 350 and response_ms = thinking + 350 × keystrokes.
// Misses are wrong answers with the same timing. θ rises 0.3 after a right answer and 0.15 after
// a miss, and decays 5% a day toward its start while unseen.
import { bagSelector } from '@/engine/bag';
import { initAdaptive, poolInfo, adaptiveSelector, type AdaptiveState } from '@/engine/adaptive/selector';
import { DAY_MS, type AdaptiveFocus } from '@/engine/adaptive/params';
import type { Focus, GameConfig, Op, Outcome, PickReason } from '@/engine/game/types';
import type { RngState } from '@/engine/ports';
import { seedStream, uniform } from '@/engine/rng';
import type { FactAttemptRow, FactStatsSnapshot, PaceRow, Selector } from '@/engine/selector';

export type Profile = 'beginner' | 'typical' | 'fluent' | 'patchy';
export const PROFILES: readonly Profile[] = ['beginner', 'typical', 'fluent', 'patchy'];
export const FOCI: readonly Focus[] = ['off', 'gentle', 'strong'];
export const ALL_OPS: readonly Op[] = ['add', 'sub', 'mul', 'div'];
const SPRINT_MS = 180_000;
const T0 = Date.UTC(2027, 0, 1, 16, 0, 0);

/** A small deterministic RNG wrapper over the engine's sfc32 (test-only). */
class Rand {
  constructor(private s: RngState) {}
  u(): number {
    const d = uniform(this.s);
    this.s = d.state;
    return d.value;
  }
  normal(): number {
    const u1 = Math.max(this.u(), 1e-12);
    const u2 = this.u();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }
  shuffle<T>(xs: T[]): T[] {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(this.u() * (i + 1));
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
    return xs;
  }
}

export interface GameStats {
  readonly day: number;
  readonly scored: number;
  readonly right: number;
  readonly success: number;
  /** A run of 4 or more misses in a row happened. */
  readonly spiral: boolean;
  /** Facts with p̂ < 0.7 at game start (adaptive view of the snapshot). */
  readonly hardAtStart: number;
  /** Facts in bucket "known" at game start. */
  readonly knownAtStart: number;
  /** Picks whose fact was in bucket "known" at pick time. */
  readonly knownPicks: number;
  /** Facts never attempted at game start. */
  readonly unseenAtStart: number;
  /** Facts attempted for the first time in this game through a pick other than warm-up or confidence. */
  readonly introduced: number;
  readonly reasons: Readonly<Partial<Record<PickReason, number>>>;
  /** Picks of the profile's weak facts (patchy only; else 0). */
  readonly weakPicks: number;
  /** Known facts at game start whose last showing was more than 40 days ago. */
  readonly staleKnown: number;
  /** Controller m at game start and end (adaptive only; 0 on Off). */
  readonly m0: number;
  readonly mEnd: number;
  /** Picks of facts with p̂ < 0.7 at pick time, and their right answers. */
  readonly hardPicks: number;
  readonly hardRight: number;
}

export interface RunResult {
  readonly profile: Profile;
  readonly focus: Focus;
  readonly games: readonly GameStats[];
  /** First game (1-based) at whose start each weak fact was "known"; null if never (patchy). */
  readonly weakKnownAt: readonly (number | null)[];
  /** Game (1-based) after which every fact had 3 or more attempts; null if never. */
  readonly allThreeAfter: number | null;
  /** Game (1-based) after which every fact had been attempted; null if never. */
  readonly allTriedAfter: number | null;
  /** Mean θ on the 50 weakest starting facts after the run. */
  readonly weakestMeanTheta: number;
  /** The Q9/Q10 snapshot after the run (for benchmarks). */
  readonly snapshot: FactStatsSnapshot;
}

/** Starting skill by profile (§4.9). */
export function startTheta(profile: Profile, tier: number, weak: boolean): number {
  const beginner = 1.5 - 0.75 * (tier - 1);
  switch (profile) {
    case 'beginner':
      return beginner;
    case 'typical':
      return beginner + 1.5;
    case 'fluent':
      return 3;
    case 'patchy':
      return weak ? -1.5 : 3;
  }
}

/** Plays `days` daily Sprints of 3 minutes with all four operations. */
export function runLearner(profile: Profile, focus: Focus, seed: number, days: number): RunResult {
  const pi = poolInfo(ALL_OPS);
  const N = pi.facts.length;
  const setup = new Rand(seedStream(seed, 'learner-setup'));
  const order = setup.shuffle(pi.facts.map((_, i) => i));
  const weakSet = new Set(profile === 'patchy' ? order.slice(0, 15) : []);
  const theta0 = pi.facts.map((f, i) => startTheta(profile, f.tier, weakSet.has(i)));
  const theta = theta0.slice();
  // The 50 weakest starting facts: lowest θ0, ties in the seeded order.
  const rank = new Map(order.map((i, k) => [i, k]));
  const weakest = pi.facts
    .map((_, i) => i)
    .sort((a, b) => theta0[a] - theta0[b] || (rank.get(a) as number) - (rank.get(b) as number))
    .slice(0, 50);
  const weakList = [...weakSet];

  const child = new Rand(seedStream(seed, `learner-child-${focus}`));
  const factRows: FactAttemptRow[][] = pi.facts.map(() => []);
  const paceRows: Record<Op, PaceRow[]> = { add: [], sub: [], mul: [], div: [] };
  const attempts = new Array<number>(N).fill(0);
  const lastSeenDay = new Array<number | null>(N).fill(null);
  let nextId = 1;
  const games: GameStats[] = [];
  const weakKnownAt: (number | null)[] = weakList.map(() => null);
  let allThreeAfter: number | null = null;
  let allTriedAfter: number | null = null;
  const snapshotOf = (startedAt: number): FactStatsSnapshot => {
    const facts: Record<Op, FactAttemptRow[]> = { add: [], sub: [], mul: [], div: [] };
    pi.facts.forEach((f, i) => {
      for (const r of factRows[i]) facts[f.op].push(r);
    });
    return { startedAt, byOp: Object.fromEntries(ALL_OPS.map((op) => [op, { facts: facts[op], pace: paceRows[op].slice() }])) };
  };

  for (let day = 0; day < days; day++) {
    const startedAt = T0 + day * DAY_MS;
    const snapshot = snapshotOf(startedAt);
    const config: GameConfig = { mode: 'sprint', durationSec: 180, focus, ops: ALL_OPS };
    // The adaptive view of the snapshot, for the statistics (also on Off).
    const view = initAdaptive({ config: { ...config, focus: focus === 'off' ? 'gentle' : (focus as AdaptiveFocus) }, stats: snapshot, rng: seedStream(0, 'child') });
    const hardAtStart = view.stats.filter((s) => s.p < 0.7).length;
    const knownAtStart = view.stats.filter((s) => s.bucket === 'known').length;
    let staleKnown = 0;
    view.stats.forEach((s, i) => {
      const seen = lastSeenDay[i];
      if (s.bucket === 'known' && seen !== null && day - seen > 40) staleKnown++;
    });
    weakList.forEach((i, k) => {
      if (weakKnownAt[k] === null && view.stats[i].bucket === 'known') weakKnownAt[k] = day + 1;
    });
    const unseenAtStart = attempts.filter((a) => a === 0).length;

    const sel = (focus === 'off' ? bagSelector : adaptiveSelector) as Selector<unknown>;
    const init = sel.init({ config, stats: snapshot, rng: seedStream(seed * 7919 + day, 'child') });
    let st = init.state;
    let rng = init.rng;
    let gameMs = 0;
    let seq = 0;
    let right = 0;
    let run = 0;
    let spiral = false;
    let knownPicks = 0;
    let weakPicks = 0;
    let introduced = 0;
    let hardPicks = 0;
    let hardRight = 0;
    const reasons: Partial<Record<PickReason, number>> = {};
    const seenToday = new Set<number>();

    while (SPRINT_MS - gameMs >= 500) {
      const before = st;
      const p = sel.pick(st, { seq: seq + 1, afterCountdown: seq === 0 }, rng);
      st = p.state;
      rng = p.rng;
      const i = pi.index.get(p.pick.fact) as number;
      const f = pi.facts[i];
      const keys = String(f.answer).length + 1;
      const think = 1200 * Math.exp(-0.4 * theta[i]) * Math.exp(0.3 * child.normal());
      const firstKey = Math.round(think + 350);
      const rt = Math.round(think + 350 * keys);
      const ok = child.u() < 1 / (1 + Math.exp(-theta[i]));
      gameMs += rt;
      if (gameMs > SPRINT_MS) break; // the problem on screen is dropped (A8)
      seq++;
      const outcome: Outcome = ok ? 'right' : 'wrong';
      const bucketNow = focus === 'off' ? view.stats[i].bucket : (before as AdaptiveState).stats[i].bucket;
      if (bucketNow === 'known') knownPicks++;
      const pNow = focus === 'off' ? view.stats[i].p : (before as AdaptiveState).stats[i].p;
      if (pNow < 0.7) {
        hardPicks++;
        if (ok) hardRight++;
      }
      if (weakSet.has(i)) weakPicks++;
      // A real introduction (§4.7 coverage floor, developer decision 2026-12-13): warm-up and
      // confidence picks of an unseen fact do not count.
      if (attempts[i] === 0 && p.pick.reason !== 'warmup' && p.pick.reason !== 'confidence') introduced++;
      reasons[p.pick.reason] = (reasons[p.pick.reason] ?? 0) + 1;
      st = sel.record(st, p.pick.fact, { outcome, responseMs: rt, firstKeyMs: firstKey, keyPresses: keys, afterCountdown: seq === 1 });
      const row: FactAttemptRow = {
        fact_row: Number(p.pick.fact.split(':')[1]),
        fact_col: Number(p.pick.fact.split(':')[2]),
        id: nextId++,
        outcome,
        response_ms: rt,
        first_key_ms: firstKey,
        key_presses: keys,
        after_countdown: seq === 1 ? 1 : 0,
        created_at: startedAt + gameMs,
      };
      factRows[i] = [row, ...factRows[i]].slice(0, 10);
      if (ok) {
        const pr = paceRows[f.op];
        pr.unshift(row);
        if (pr.length > 200) pr.pop();
      }
      attempts[i]++;
      lastSeenDay[i] = day;
      seenToday.add(i);
      if (ok) {
        right++;
        run = 0;
        theta[i] += 0.3;
      } else {
        run++;
        if (run >= 4) spiral = true;
        theta[i] += 0.15;
      }
    }
    for (let i = 0; i < N; i++) if (!seenToday.has(i)) theta[i] = theta0[i] + 0.95 * (theta[i] - theta0[i]);

    games.push({
      day,
      scored: seq,
      right,
      success: seq === 0 ? 0 : right / seq,
      spiral,
      hardAtStart,
      knownAtStart,
      knownPicks,
      unseenAtStart,
      introduced,
      reasons,
      weakPicks,
      staleKnown,
      m0: focus === 'off' ? 0 : (init.state as AdaptiveState).m0,
      mEnd: focus === 'off' ? 0 : (st as AdaptiveState).m,
      hardPicks,
      hardRight,
    });
    if (allThreeAfter === null && attempts.every((a) => a >= 3)) allThreeAfter = day + 1;
    if (allTriedAfter === null && attempts.every((a) => a >= 1)) allTriedAfter = day + 1;
  }
  const weakestMeanTheta = weakest.reduce((a, i) => a + theta[i], 0) / weakest.length;
  return { profile, focus, games, weakKnownAt, allThreeAfter, allTriedAfter, weakestMeanTheta, snapshot: snapshotOf(T0 + days * DAY_MS) };
}

/** The snapshot a simulated child's next game would load after `days` games. */
export function runLearnerSnapshot(profile: Profile, focus: Focus, seed: number, days: number): FactStatsSnapshot {
  return runLearner(profile, focus, seed, days).snapshot;
}
