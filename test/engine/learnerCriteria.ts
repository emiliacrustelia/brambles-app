// The six §4.9 pass criteria, measured on simulated-learner runs (learnerSim.ts). Pure
// measurement: the Monte Carlo test decides what to assert.
import type { Focus } from '@/engine/game/types';
import { ADAPTIVE_PARAMS } from '@/engine/adaptive/params';
import type { Profile, RunResult } from './learnerSim';

export const DAYS = 60;
/** Criterion 4's extended run for the typical profile. */
export const EXTENDED_DAYS = 120;
const EPS = 1e-9;

export interface BandMetrics {
  /** Games 5–60 that had hard facts at their start. */
  readonly games: number;
  readonly meanSuccess: number;
  readonly inBandShare: number;
}

/** Criterion 1 inputs: games from 5 on (1-based) with hard facts at their start. */
export function band(r: RunResult, focus: Exclude<Focus, 'off'>, onlyWithHard = true): BandMetrics {
  const [lo, hi] = ADAPTIVE_PARAMS.levels[focus].band;
  const g = r.games.slice(4, DAYS).filter((x) => !onlyWithHard || x.hardAtStart > 0);
  const mean = g.reduce((a, x) => a + x.success, 0) / Math.max(1, g.length);
  const inBand = g.filter((x) => x.success >= lo - EPS && x.success <= hi + EPS).length / Math.max(1, g.length);
  return { games: g.length, meanSuccess: mean, inBandShare: inBand };
}

/** Criterion 2: the weak facts' share of picks over games 1–10. */
export function weakShare(r: RunResult): number {
  const g = r.games.slice(0, 10);
  return g.reduce((a, x) => a + x.weakPicks, 0) / g.reduce((a, x) => a + x.scored, 0);
}

/** Criterion 2: mean game at whose start a weak fact was "known" (61 if never). */
export function gamesToKnown(r: RunResult): number {
  const xs = r.weakKnownAt.map((x) => x ?? DAYS + 1);
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** Criterion 3: the lowest share of known-fact picks in a game with 30 or more known facts. */
export function minKnownShare(r: RunResult): number | null {
  const g = r.games.slice(0, DAYS).filter((x) => x.knownAtStart >= 30);
  if (g.length === 0) return null;
  return Math.min(...g.map((x) => x.knownPicks / x.scored));
}

/** Criterion 3: known facts left unseen for more than 40 days (summed over game starts). */
export function staleKnown(r: RunResult): number {
  return r.games.slice(0, DAYS).reduce((a, x) => a + x.staleKnown, 0);
}

/**
 * Criterion 4 ("the coverage floor holds in every game"): games that reached problem 17 (so
 * slots 15 and 16 existed) with 2 or more unseen facts at their start but introduced fewer than 2.
 */
export function coverageMisses(r: RunResult): number {
  return r.games.filter((x) => x.scored >= 17 && x.unseenAtStart >= 2 && x.introduced < 2).length;
}

/** Criterion 5: share of games with 4 misses in a row. */
export function spiralShare(r: RunResult): number {
  const g = r.games.slice(0, DAYS);
  return g.filter((x) => x.spiral).length / g.length;
}

export interface Row {
  readonly profile: Profile;
  readonly focus: Focus;
  readonly problemsPerGame: number;
  readonly band: BandMetrics;
  readonly weakShare: number;
  readonly gamesToKnown: number;
  readonly minKnownShare: number | null;
  readonly staleKnown: number;
  readonly allThreeAfter: number | null;
  readonly allTriedAfter: number | null;
  readonly coverageMisses: number;
  readonly spiralShare: number;
  readonly weakestMeanTheta: number;
}

export function rowOf(r: RunResult): Row {
  const g = r.games.slice(0, DAYS);
  return {
    profile: r.profile,
    focus: r.focus,
    problemsPerGame: g.reduce((a, x) => a + x.scored, 0) / g.length,
    band: band(r, r.focus === 'off' ? 'gentle' : r.focus),
    weakShare: r.profile === 'patchy' ? weakShare(r) : 0,
    gamesToKnown: r.profile === 'patchy' ? gamesToKnown(r) : 0,
    minKnownShare: minKnownShare(r),
    staleKnown: staleKnown(r),
    allThreeAfter: r.allThreeAfter,
    allTriedAfter: r.allTriedAfter,
    coverageMisses: coverageMisses(r),
    spiralShare: spiralShare(r),
    weakestMeanTheta: r.weakestMeanTheta,
  };
}

const f2 = (x: number) => x.toFixed(2);
const f3 = (x: number) => x.toFixed(3);

/** A Markdown table of the measurements, for the test log and reports. */
export function table(rows: readonly Row[]): string {
  const head =
    '| profile | focus | problems/game | mean success g5+ (hard games) | in band | weak share g1-10 | games to known (weak) | min known share | stale known | all ≥3 after | all tried after | coverage misses | 4-miss games | θ̄ 50 weakest |';
  const sep = `|${' --- |'.repeat(14)}`;
  const lines = rows.map(
    (r) =>
      `| ${r.profile} | ${r.focus} | ${r.problemsPerGame.toFixed(0)} | ${f3(r.band.meanSuccess)} (${r.band.games}) | ${f2(r.band.inBandShare)} | ${f3(r.weakShare)} | ${f2(r.gamesToKnown)} | ${r.minKnownShare === null ? '—' : f2(r.minKnownShare)} | ${r.staleKnown} | ${r.allThreeAfter ?? '—'} | ${r.allTriedAfter ?? '—'} | ${r.coverageMisses} | ${f3(r.spiralShare)} | ${f2(r.weakestMeanTheta)} |`,
  );
  return [head, sep, ...lines].join('\n');
}
