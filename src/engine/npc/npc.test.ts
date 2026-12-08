// NPC presets, calibration and the per-problem process (PLAN §5.1–§5.3, S18, A10–A12). The Monte
// Carlo acceptance test (§5.5) is in npc.montecarlo.test.ts.
import * as fc from 'fast-check';

import type { NpcConfig } from '../game/types';
import type { NpcParams, RngState } from '../ports';
import { seedStream, uniform } from '../rng';
import { calibrateTruncLogNormal } from './lognormal';
import { NPC_PRESETS, lognormalNpc, npcParams, npcSpec, sampleNpcProblem } from './npc';

const pcts = Array.from({ length: 21 }, (_, i) => i * 5);
const avgs = Array.from({ length: 19 }, (_, i) => 1 + i * 0.5);

/** Any valid NPC config (§5.1, A12). */
const npcConfig: fc.Arbitrary<NpcConfig> = fc.oneof(
  fc.constantFrom<NpcConfig>({ preset: 'easy' }, { preset: 'medium' }, { preset: 'hard' }),
  fc.record({
    preset: fc.constant('custom' as const),
    accuracyPct: fc.constantFrom(...pcts),
    skipPct: fc.constantFrom(...pcts),
    avgSec: fc.constantFrom(...avgs),
  }),
);

const rngState: fc.Arbitrary<RngState> = fc.integer({ min: 0, max: 2 ** 32 - 1 }).map((s) => seedStream(s, 'npc'));

describe('npcSpec (§5.1, A10, A12)', () => {
  it.each([
    ['easy', 4000, 1000, 15000, 0.75, 0.2],
    ['medium', 4000, 1000, 15000, 0.9, 0],
    ['hard', 2000, 500, 5000, 0.99, 0],
  ] as const)('%s: avg %p ms, min %p, max %p, accuracy %p, skip %p', (preset, avgMs, minMs, maxMs, accuracy, skip) => {
    expect(npcSpec({ preset })).toEqual({ avgMs, minMs, maxMs, accuracy, skip });
    expect(minMs).toBe(avgMs / 4);
  });

  it('overall right / wrong / skipped and expected points per problem match §5.1 and §5.2', () => {
    const overall = (p: string) => {
      const s = NPC_PRESETS[p as 'easy'];
      return [(1 - s.skip) * s.accuracy, (1 - s.skip) * (1 - s.accuracy), s.skip].map((x) => Math.round(x * 100));
    };
    expect(overall('easy')).toEqual([60, 20, 20]);
    expect(overall('medium')).toEqual([90, 10, 0]);
    expect(overall('hard')).toEqual([99, 1, 0]);
    const points = (p: string) => {
      const s = NPC_PRESETS[p as 'easy'];
      return 3 * (1 - s.skip) * s.accuracy - (1 - s.skip) * (1 - s.accuracy);
    };
    expect(points('easy')).toBeCloseTo(1.6, 12);
    expect(points('medium')).toBeCloseTo(2.6, 12);
    expect(points('hard')).toBeCloseTo(2.96, 12);
  });

  it('custom: min = A/4, max = 4A, percentages become probabilities', () => {
    expect(npcSpec({ preset: 'custom', accuracyPct: 90, skipPct: 20, avgSec: 2.5 })).toEqual({
      avgMs: 2500,
      minMs: 625,
      maxMs: 10000,
      accuracy: 0.9,
      skip: 0.2,
    });
    expect(npcSpec({ preset: 'custom', accuracyPct: 0, skipPct: 100, avgSec: 10 })).toEqual({
      avgMs: 10000,
      minMs: 2500,
      maxMs: 40000,
      accuracy: 0,
      skip: 1,
    });
  });

  it.each([
    { accuracyPct: 90, skipPct: 0, avgSec: 0.5 },
    { accuracyPct: 90, skipPct: 0, avgSec: 10.5 },
    { accuracyPct: 90, skipPct: 0, avgSec: 1.25 },
    { accuracyPct: 90, skipPct: 0, avgSec: NaN },
    { accuracyPct: 92, skipPct: 0, avgSec: 4 },
    { accuracyPct: 105, skipPct: 0, avgSec: 4 },
    { accuracyPct: -5, skipPct: 0, avgSec: 4 },
    { accuracyPct: 90, skipPct: 2.5, avgSec: 4 },
    { accuracyPct: 90, skipPct: 110, avgSec: 4 },
  ])('rejects custom %p (A12 grid)', (c) => {
    expect(() => npcSpec({ preset: 'custom', ...c })).toThrow(expect.objectContaining({ code: 'ASSERTION_FAILED' }));
  });

  it('rejects an unknown preset', () => {
    expect(() => npcSpec({ preset: 'impossible' } as unknown as NpcConfig)).toThrow(expect.objectContaining({ code: 'ASSERTION_FAILED' }));
  });
});

describe('npcParams (§5.3)', () => {
  it('easy and medium share μ = 1.2494 and σ = 0.5287 (log seconds); hard μ = 0.6328, σ = 0.3665', () => {
    for (const preset of ['easy', 'medium'] as const) {
      const p = npcParams({ preset });
      expect(Math.abs(p.mu - 1.2494)).toBeLessThan(1e-4);
      expect(Math.abs(p.sigma - 0.5287)).toBeLessThan(5e-5);
    }
    const h = npcParams({ preset: 'hard' });
    expect(Math.abs(h.mu - 0.6328)).toBeLessThan(1e-4);
    expect(Math.abs(h.sigma - 0.3665)).toBeLessThan(5e-5);
  });

  it('custom: μ − ln A = −0.1537 for every average, whatever accuracy and skip', () => {
    for (const avgSec of avgs) {
      const p = npcParams({ preset: 'custom', accuracyPct: 50, skipPct: 20, avgSec });
      expect(Math.abs(p.mu - Math.log(avgSec) + 0.1537)).toBeLessThan(1e-4);
      expect(Math.abs(p.sigma - 0.5545)).toBeLessThan(5e-5);
    }
  });

  it('carries the cached calibration and the spec, as plain serialisable data', () => {
    const p = npcParams({ preset: 'easy' });
    const d = calibrateTruncLogNormal(4, 1, 15);
    expect(p).toEqual({ avgMs: 4000, minMs: 1000, maxMs: 15000, mu: d.mu, sigma: d.sigma, cdfMin: d.cdfMin, cdfMax: d.cdfMax, skip: 0.2, accuracy: 0.75 });
    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
  });
});

describe('sampleNpcProblem (§5.2)', () => {
  it('consumes exactly three uniforms (time, skip, correct) whatever the outcome, and applies them in that order (fast-check)', () => {
    fc.assert(
      fc.property(npcConfig, rngState, (c, rng) => {
        const p = npcParams(c);
        const u1 = uniform(rng);
        const u2 = uniform(u1.state);
        const u3 = uniform(u2.state);
        const r = sampleNpcProblem(p, rng);
        expect(r.rng).toEqual(u3.state);
        const want = u2.value < p.skip ? 'skipped' : u3.value < p.accuracy ? 'right' : 'wrong';
        expect(r.sample.outcome).toBe(want);
        // The time comes from the first uniform only, monotonically.
        const other = sampleNpcProblem(p, rng);
        expect(other).toEqual(r);
      }),
    );
  });

  it('times are whole milliseconds inside [minMs, maxMs] (fast-check)', () => {
    fc.assert(
      fc.property(npcConfig, rngState, fc.integer({ min: 1, max: 40 }), (c, start, n) => {
        const p = npcParams(c);
        let rng = start;
        for (let i = 0; i < n; i++) {
          const r = sampleNpcProblem(p, rng);
          rng = r.rng;
          expect(Number.isInteger(r.sample.timeMs)).toBe(true);
          expect(r.sample.timeMs).toBeGreaterThanOrEqual(p.minMs);
          expect(r.sample.timeMs).toBeLessThanOrEqual(p.maxMs);
        }
      }),
    );
  });

  it('a longer first uniform never gives a shorter time (inverse CDF is monotone)', () => {
    const p = npcParams({ preset: 'medium' });
    const samples: { u: number; t: number }[] = [];
    let rng = seedStream(1, 'npc');
    for (let i = 0; i < 2000; i++) {
      const u = uniform(rng).value;
      const r = sampleNpcProblem(p, rng);
      samples.push({ u, t: r.sample.timeMs });
      rng = r.rng;
    }
    samples.sort((a, b) => a.u - b.u);
    for (let i = 1; i < samples.length; i++) expect(samples[i].t).toBeGreaterThanOrEqual(samples[i - 1].t);
  });

  it('skip 100% always skips; skip 0% never does; accuracy 100% / 0% always right / wrong', () => {
    const run = (c: NpcConfig) => {
      const p = npcParams(c);
      let rng = seedStream(5, 'npc');
      const seen = new Set<string>();
      for (let i = 0; i < 500; i++) {
        const r = sampleNpcProblem(p, rng);
        seen.add(r.sample.outcome);
        rng = r.rng;
      }
      return [...seen].sort();
    };
    expect(run({ preset: 'custom', accuracyPct: 100, skipPct: 100, avgSec: 3 })).toEqual(['skipped']);
    expect(run({ preset: 'custom', accuracyPct: 100, skipPct: 0, avgSec: 3 })).toEqual(['right']);
    expect(run({ preset: 'custom', accuracyPct: 0, skipPct: 0, avgSec: 3 })).toEqual(['wrong']);
    expect(run({ preset: 'easy' })).toEqual(['right', 'skipped', 'wrong']);
  });

  it('a skipped problem still takes time (skips included, §5.2)', () => {
    const p = npcParams({ preset: 'custom', accuracyPct: 50, skipPct: 100, avgSec: 4 });
    const r = sampleNpcProblem(p, seedStream(9, 'npc'));
    expect(r.sample.outcome).toBe('skipped');
    expect(r.sample.timeMs).toBeGreaterThanOrEqual(1000);
  });
});

describe('lognormalNpc (C3 NpcModel)', () => {
  it('calibrate is npcParams; sample ignores k (A11: outcomes do not depend on the fact or index)', () => {
    expect(lognormalNpc.calibrate({ preset: 'hard' })).toEqual(npcParams({ preset: 'hard' }));
    const p: NpcParams = npcParams({ preset: 'easy' });
    const rng = seedStream(42, 'npc');
    expect(lognormalNpc.sample(p, 0, rng)).toEqual(sampleNpcProblem(p, rng));
    expect(lognormalNpc.sample(p, 17, rng)).toEqual(sampleNpcProblem(p, rng));
  });

  it('is pure: the input RNG state is not mutated', () => {
    const rng = seedStream(42, 'npc');
    const copy = { ...rng };
    lognormalNpc.sample(npcParams({ preset: 'easy' }), 0, rng);
    expect(rng).toEqual(copy);
  });
});
