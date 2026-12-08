// Monte Carlo acceptance test for the NPC (PLAN §5.5). Deterministic in CI: fixed seeds.
//
// Nightly: NPC_MC_SEED=random draws a fresh base seed (shown in the test titles, so a failure
// names it); NPC_MC_SEED=<integer> replays a given seed.
//
// Grid bounds (developer decision, 2026-12-07; deviates from §5.5's ±0.5 pp): the custom grid
// keeps the plan's N = 50,000 per config but checks skip and accuracy to ±1.2 pp. At 50,000 the
// plan's ±0.5 pp is only about 2σ for accuracy 50% (40,000 attempts) and 2.8σ for skip 20%, so
// roughly 40% of random-seed runs would fail by chance alone. ±1.2 pp is 4.8σ and 6.7σ there
// (about 1 false failure in 10,000 nightly runs). The presets (N = 200,000) keep ±0.5 pp, which
// is at least 4.5σ for every preset rate.
import { randomInt } from 'node:crypto';

import { simulateNpcGame } from '../../../test/engine/npcSim';
import type { NpcConfig, NpcPreset } from '../game/types';
import type { RngState } from '../ports';
import { seedStream } from '../rng';
import { truncatedMean } from './lognormal';
import { npcParams, sampleNpcProblem } from './npc';

const FIXED_SEED = 0xc0ffee;

function baseSeed(): { seed: number; nightly: boolean } {
  const env = process.env.NPC_MC_SEED;
  if (env === undefined || env === '') return { seed: FIXED_SEED, nightly: false };
  if (env === 'random') return { seed: randomInt(0, 2 ** 32), nightly: true };
  const n = Number(env);
  if (!Number.isInteger(n) || n < 0 || n >= 2 ** 32) throw new RangeError('NPC_MC_SEED must be "random" or an integer in [0, 2^32)');
  return { seed: n, nightly: true };
}

const { seed: SEED, nightly: NIGHTLY } = baseSeed();
const PRESET_N = 200_000;
const GRID_N = 50_000;
/** Skip and accuracy bounds: the plan's ±0.5 pp for presets, ±1.2 pp for the grid (see above). */
const PRESET_RATE_TOL = 0.005;
const GRID_RATE_TOL = 0.012;
const GAMES = 2_000;

interface Tally {
  n: number;
  sumMs: number;
  maxMs: number;
  outOfRange: number;
  skipped: number;
  right: number;
  wrong: number;
}

function tally(c: NpcConfig, n: number, rng0: RngState): Tally {
  const p = npcParams(c);
  let rng = rng0;
  const t: Tally = { n, sumMs: 0, maxMs: 0, outOfRange: 0, skipped: 0, right: 0, wrong: 0 };
  for (let i = 0; i < n; i++) {
    const r = sampleNpcProblem(p, rng);
    rng = r.rng;
    const ms = r.sample.timeMs;
    if (ms < p.minMs || ms > p.maxMs) t.outOfRange++;
    t.sumMs += ms;
    if (ms > t.maxMs) t.maxMs = ms;
    if (r.sample.outcome === 'skipped') t.skipped++;
    else if (r.sample.outcome === 'right') t.right++;
    else t.wrong++;
  }
  return t;
}

/** The checks shared by presets and the grid (§5.5 rows 1–5). */
function expectSpec(c: NpcConfig, t: Tally, meanTol: number, rateTol: number): void {
  const p = npcParams(c);
  expect(t.outOfRange).toBe(0);
  const analytic = truncatedMean(p.mu, p.sigma, Math.log(p.minMs / 1000), Math.log(p.maxMs / 1000));
  expect(Math.abs(analytic - p.avgMs / 1000)).toBeLessThan(1e-6);
  expect(Math.abs(t.sumMs / t.n - p.avgMs) / p.avgMs).toBeLessThan(meanTol);
  expect(Math.abs(t.skipped / t.n - p.skip)).toBeLessThan(rateTol);
  const attempted = t.right + t.wrong;
  if (p.skip < 1) expect(Math.abs(t.right / attempted - p.accuracy)).toBeLessThan(rateTol);
  else expect(attempted).toBe(0);
}

const PRESETS: readonly NpcPreset[] = ['easy', 'medium', 'hard'];
const REFERENCE_SCORE: Readonly<Record<NpcPreset, number>> = { easy: 119, medium: 194, hard: 443 };
const REFERENCE_PROBLEMS: Readonly<Record<NpcPreset, number>> = { easy: 74.7, medium: 74.6, hard: 149.5 };

describe(`NPC Monte Carlo, base seed ${SEED}${NIGHTLY ? ' (nightly)' : ''} (§5.5)`, () => {
  describe.each(PRESETS)('preset %s, N = 200,000', (preset) => {
    let t: Tally;
    beforeAll(() => {
      t = tally({ preset }, PRESET_N, seedStream(SEED, `npc-mc-${preset}`));
    });

    it('every sample in [min, max]; analytic mean within 1e-6; sample mean ±1%; skip and accuracy ±0.5 pp', () => {
      expectSpec({ preset }, t, 0.01, PRESET_RATE_TOL);
    });

    it('tail reachable: observed max ≥ 0.8 × max', () => {
      expect(t.maxMs).toBeGreaterThanOrEqual(0.8 * npcParams({ preset }).maxMs);
    });

    if (preset === 'easy') {
      it('easy overall: right 60% ± 0.5 pp, wrong 20% ± 0.5 pp', () => {
        expect(Math.abs(t.right / t.n - 0.6)).toBeLessThan(PRESET_RATE_TOL);
        expect(Math.abs(t.wrong / t.n - 0.2)).toBeLessThan(PRESET_RATE_TOL);
      });
    }

    it(`2,000 simulated 5-minute games: mean score within ±3% of ${REFERENCE_SCORE[preset]}`, () => {
      const p = npcParams({ preset });
      let score = 0;
      let problems = 0;
      for (let g = 0; g < GAMES; g++) {
        // Game seeds as the engine stores them; the NPC plays its 'npc' stream like the reducer.
        const r = simulateNpcGame(p, (SEED + PRESETS.indexOf(preset) * GAMES + g) >>> 0);
        score += r.score;
        problems += r.problems;
      }
      expect(Math.abs(score / GAMES / REFERENCE_SCORE[preset] - 1)).toBeLessThan(0.03);
      // Not a §5.5 row, but in the §5.3 table: problems per 5 minutes.
      expect(Math.abs(problems / GAMES / REFERENCE_PROBLEMS[preset] - 1)).toBeLessThan(0.03);
    });
  });

  describe(`custom grid, 60 configs, N = ${GRID_N.toLocaleString('en-US')} each`, () => {
    const grid: NpcConfig[] = [];
    for (const avgSec of [1, 2.5, 4, 7, 10])
      for (const accuracyPct of [0, 50, 90, 100])
        for (const skipPct of [0, 20, 100]) grid.push({ preset: 'custom', accuracyPct, skipPct, avgSec });

    it('has 60 configs', () => expect(grid).toHaveLength(60));

    it.each(grid.map((c, i) => [i, c] as const))(
      'config %i %o: in range; analytic mean within 1e-6; sample mean ±1.5%; skip and accuracy ±1.2 pp',
      (i, c) => {
        expectSpec(c, tally(c, GRID_N, seedStream(SEED, `npc-mc-grid-${i}`)), 0.015, GRID_RATE_TOL);
      },
    );
  });
});
