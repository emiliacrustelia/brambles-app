// Bucket shares and the success controller (PLAN §4.3, §4.4, §4.5).
import * as fc from 'fast-check';

import { controllerStep, effectiveShares, expectedSuccess, initialM, rollingSuccess } from './controller';
import { ADAPTIVE_PARAMS as P, BUCKETS } from './params';

const ALL = { struggling: true, learning: true, known: true, new: true };
const GENTLE = P.levels.gentle;
const STRONG = P.levels.strong;
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

describe('effectiveShares (§4.3 "Bucket shares")', () => {
  it('m = 1 gives the §4.5 mix', () => {
    for (const lv of [GENTLE, STRONG]) {
      const s = effectiveShares(lv.shares, 1, ALL);
      for (const b of BUCKETS) expect(s[b]).toBeCloseTo(lv.shares[b], 12);
    }
  });

  it('struggling and new scale with m, learning keeps its share, known takes the rest', () => {
    const s = effectiveShares(GENTLE.shares, 0.5, ALL);
    expect(s.struggling).toBeCloseTo(0.1, 12);
    expect(s.new).toBeCloseTo(0.05, 12);
    expect(s.learning).toBeCloseTo(0.25, 12);
    expect(s.known).toBeCloseTo(0.6, 12);
  });

  it('known never drops under 20%: the other three scale down together', () => {
    const s = effectiveShares(STRONG.shares, 2, ALL); // 0.6 + 0.2 + 0.25 = 1.05 > 0.8
    expect(s.known).toBeCloseTo(0.2, 12);
    expect(s.struggling / s.new).toBeCloseTo(3, 12);
    expect(s.struggling / s.learning).toBeCloseTo(0.6 / 0.25, 12);
  });

  it("an empty bucket's share goes to the others in proportion", () => {
    const s = effectiveShares(GENTLE.shares, 1, { ...ALL, struggling: false });
    expect(s.struggling).toBe(0);
    expect(s.learning).toBeCloseTo(0.25 / 0.8, 12);
    expect(s.known).toBeCloseTo(0.45 / 0.8, 12);
    expect(s.new).toBeCloseTo(0.1 / 0.8, 12);
    expect(effectiveShares(GENTLE.shares, 1, { struggling: false, learning: false, known: false, new: false })).toEqual({
      struggling: 0,
      learning: 0,
      known: 0,
      new: 0,
    });
  });

  it('always sums to 1 with known ≥ 20% when every bucket is present (fast-check)', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.25, max: 2, noNaN: true }), fc.boolean(), (m, strong) => {
        const s = effectiveShares((strong ? STRONG : GENTLE).shares, m, ALL);
        expect(sum(s)).toBeCloseTo(1, 9);
        expect(s.known).toBeGreaterThanOrEqual(0.2 - 1e-12);
      }),
    );
  });
});

describe('initialM (§4.3 "Game start")', () => {
  it('sets the expected success to the target when reachable', () => {
    const meanP = { struggling: 0.4, learning: 0.75, known: 0.97, new: 0.8 };
    const m = initialM(GENTLE, meanP);
    expect(m).toBeGreaterThan(0.25);
    expect(m).toBeLessThan(2);
    expect(expectedSuccess(GENTLE.shares, m, meanP)).toBeCloseTo(0.85, 6);
  });

  it('clamps to 0.25 when even the easiest mix misses the target, and to 2 when the hardest beats it', () => {
    expect(initialM(GENTLE, { struggling: 0.3, learning: 0.5, known: 0.6, new: 0.5 })).toBe(0.25);
    expect(initialM(GENTLE, { struggling: 0.95, learning: 0.97, known: 0.99, new: 0.95 })).toBe(2);
  });

  it('a flat mix (only new facts) goes to 2 when easy enough and to 0.25 when not', () => {
    expect(initialM(GENTLE, { struggling: null, learning: null, known: null, new: 0.9 })).toBe(2);
    expect(initialM(GENTLE, { struggling: null, learning: null, known: null, new: 0.55 })).toBe(0.25);
  });

  it('handles a mix where the hard buckets are the easier ones (success rises with m)', () => {
    const meanP = { struggling: 0.95, learning: 0.8, known: 0.7, new: 0.95 };
    const m = initialM(GENTLE, meanP);
    expect(expectedSuccess(GENTLE.shares, m, meanP)).toBeCloseTo(0.85, 6);
  });
});

describe('rollingSuccess and the live controller (§4.3)', () => {
  it('pads with target-rate results while fewer than 10 are scored', () => {
    expect(rollingSuccess([], 0.85)).toBeCloseTo(0.85, 12);
    expect(rollingSuccess([0], 0.85)).toBeCloseTo((0 + 0.85 * 9) / 10, 12);
    expect(rollingSuccess([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0], 0.85)).toBeCloseTo(0.8, 12);
  });

  it('steps at both band edges: 80% and 90% are inside on Gentle', () => {
    const band = GENTLE.band;
    expect(controllerStep(1, 1.5, 0.8, band)).toEqual({ m: 1.05, newPaused: false }); // drift 10% toward m0
    expect(controllerStep(1, 1.5, 0.9, band)).toEqual({ m: 1.05, newPaused: false });
    expect(controllerStep(1, 1.5, 0.79, band)).toEqual({ m: 0.8, newPaused: true });
    expect(controllerStep(1, 1.5, 0.91, band)).toEqual({ m: 1.25, newPaused: false });
  });

  it('steps at both band edges on Strong (75% and 85%)', () => {
    const band = STRONG.band;
    expect(controllerStep(1, 1, 0.75, band).m).toBe(1);
    expect(controllerStep(1, 1, 0.85, band).m).toBe(1);
    expect(controllerStep(1, 1, 0.7, band)).toEqual({ m: 0.8, newPaused: true });
    expect(controllerStep(1, 1, 0.9, band)).toEqual({ m: 1.25, newPaused: false });
  });

  it('clamps m to 0.25-2', () => {
    expect(controllerStep(0.3, 1, 0, GENTLE.band).m).toBe(0.25);
    expect(controllerStep(1.9, 1, 1, GENTLE.band).m).toBe(2);
    fc.assert(
      fc.property(fc.double({ min: 0.25, max: 2, noNaN: true }), fc.double({ min: 0.25, max: 2, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (m, m0, s) => {
        const r = controllerStep(m, m0, s, GENTLE.band);
        expect(r.m).toBeGreaterThanOrEqual(0.25);
        expect(r.m).toBeLessThanOrEqual(2);
      }),
    );
  });
});
