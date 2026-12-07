// Truncated log-normal calibration and sampling (PLAN §5.3, §5.5, A10).
import * as fc from 'fast-check';

import {
  MAX_ITERATIONS,
  calibrateTruncLogNormal,
  clamp,
  sampleTruncLogNormal,
  sigmaFor,
  truncatedMean,
  type TruncLogNormal,
} from './lognormal';
import { normalCdf } from './normal';

/** The q-quantile of the calibrated distribution (the sampler's map at u = q, unclamped). */
const quantile = (d: TruncLogNormal, q: number) => sampleTruncLogNormal(d, q, 0, Infinity);

describe('the §5.3 reference table (seconds)', () => {
  // [config, avg, min, max, σ, μ, median, p90, p99]. The plan's p90 and p99 are empirical
  // quantiles of a 200,000-sample Python run, so they carry sampling noise; the analytic
  // quantiles (easy/medium 6.834 s and 11.358 s, hard 2.990 s and 4.221 s, cross-checked with
  // scipy) are compared to them within 1% and pinned to 1e-3 separately.
  const rows = [
    ['easy/medium', 4, 1, 15, 0.5287, 1.2494, 3.49, 6.85, 11.4],
    ['hard', 2, 0.5, 5, 0.3665, 0.6328, 1.88, 3.0, 4.23],
  ] as const;

  it.each(rows)('%s: σ, μ (±1e-4), median, mean, p90 and p99 match', (_name, avg, min, max, sigma, mu, median, p90, p99) => {
    const d = calibrateTruncLogNormal(avg, min, max);
    expect(Math.abs(d.sigma - sigma)).toBeLessThan(5e-5);
    expect(Math.abs(d.mu - mu)).toBeLessThan(1e-4);
    expect(Math.abs(Math.exp(d.mu) - median)).toBeLessThan(0.005);
    expect(Math.abs(truncatedMean(d.mu, d.sigma, Math.log(min), Math.log(max)) - avg)).toBeLessThan(1e-6);
    expect(Math.abs(quantile(d, 0.9) / p90 - 1)).toBeLessThan(0.01);
    expect(Math.abs(quantile(d, 0.99) / p99 - 1)).toBeLessThan(0.01);
  });

  it.each([
    [4, 1, 15, 6.83358, 11.35771],
    [2, 0.5, 5, 2.99046, 4.22111],
  ])('analytic p90 and p99 for avg %p on [%p, %p] are %p and %p (scipy cross-check)', (avg, min, max, p90, p99) => {
    const d = calibrateTruncLogNormal(avg, min, max);
    expect(Math.abs(quantile(d, 0.9) - p90)).toBeLessThan(1e-3);
    expect(Math.abs(quantile(d, 0.99) - p99)).toBeLessThan(1e-3);
  });

  it('custom: σ = 0.5545 and μ − ln A = −0.1537 (±1e-4) for every average on the A12 grid; e^μ = 0.857·A', () => {
    const offsets: number[] = [];
    for (let a = 1; a <= 10; a += 0.5) {
      const d = calibrateTruncLogNormal(a, a / 4, 4 * a);
      expect(Math.abs(d.sigma - 0.5545)).toBeLessThan(5e-5);
      expect(Math.abs(d.mu - Math.log(a) + 0.1537)).toBeLessThan(1e-4);
      expect(Math.abs(Math.exp(d.mu) / a - 0.857)).toBeLessThan(5e-4);
      offsets.push(d.mu - Math.log(a));
    }
    // Scale invariance: the offset is the same constant for every A (to the bisection tolerance).
    for (const o of offsets) expect(Math.abs(o - offsets[0])).toBeLessThan(1e-8);
  });
});

describe('calibrateTruncLogNormal', () => {
  it('σ = ln(max / avg) / 2.5 (A10)', () => {
    expect(sigmaFor(4, 15)).toBeCloseTo(Math.log(3.75) / 2.5, 15);
  });

  it('caches α, β, Φ(α), Φ(β) consistent with μ and σ (§5.3 step 4)', () => {
    const d = calibrateTruncLogNormal(4, 1, 15);
    expect(d.alpha).toBeCloseTo((Math.log(1) - d.mu) / d.sigma, 14);
    expect(d.beta).toBeCloseTo((Math.log(15) - d.mu) / d.sigma, 14);
    expect(d.cdfMin).toBe(normalCdf(d.alpha));
    expect(d.cdfMax).toBe(normalCdf(d.beta));
    expect(d.min).toBe(1);
    expect(d.max).toBe(15);
    expect(d.iterations).toBeGreaterThan(0);
    expect(d.iterations).toBeLessThan(MAX_ITERATIONS);
  });

  it.each([
    [1, 1, 15],
    [15, 1, 15],
    [0.5, 1, 15],
    [4, 0, 15],
    [4, -1, 15],
    [4, 1, Infinity],
    [NaN, 1, 15],
    [4, NaN, 15],
  ])('rejects avg %p on [%p, %p] (§5.3 step 1: min < avg < max)', (avg, min, max) => {
    expect(() => calibrateTruncLogNormal(avg, min, max)).toThrow(expect.objectContaining({ code: 'ASSERTION_FAILED' }));
  });

  // The root lies inside the bracket [a − 6σ, b + 6σ] when avg/min and max/avg are not tiny
  // compared with e^{σ/6}; every NPC config has avg/min = 4 and max/avg ∈ {2.5, 3.75, 4}.
  it('the analytic mean after calibration is within 1e-9 relative of the average (fast-check)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.05, max: 100, noNaN: true }),
        fc.double({ min: 2, max: 20, noNaN: true }),
        fc.double({ min: 1.5, max: 20, noNaN: true }),
        (avg, lowRatio, highRatio) => {
          const min = avg / lowRatio;
          const max = avg * highRatio;
          const d = calibrateTruncLogNormal(avg, min, max);
          expect(Math.abs(truncatedMean(d.mu, d.sigma, Math.log(min), Math.log(max)) - avg)).toBeLessThan(1e-9 * avg);
          expect(d.cdfMin).toBeLessThan(d.cdfMax);
        },
      ),
    );
  });

  it('m(μ) is strictly increasing in μ (fast-check)', () => {
    const a = Math.log(1);
    const b = Math.log(15);
    const s = sigmaFor(4, 15);
    fc.assert(
      fc.property(fc.double({ min: a - 6 * s, max: b + 6 * s, noNaN: true }), fc.double({ min: 1e-3, max: 1, noNaN: true }), (mu, d) => {
        expect(truncatedMean(mu + d, s, a, b)).toBeGreaterThan(truncatedMean(mu, s, a, b));
      }),
    );
  });

  it('m(μ) tends to min and max at the ends of the bisection bracket', () => {
    const s = sigmaFor(4, 15);
    const b = Math.log(15);
    expect(truncatedMean(0 - 6 * s, s, 0, b)).toBeLessThan(1.2);
    expect(truncatedMean(b + 6 * s, s, 0, b)).toBeGreaterThan(13.5);
  });
});

describe('sampleTruncLogNormal', () => {
  const d = calibrateTruncLogNormal(4, 1, 15);

  it('maps u = 0 to min and u → 1 to max', () => {
    expect(sampleTruncLogNormal(d, 0, 1, 15)).toBeCloseTo(1, 9);
    expect(sampleTruncLogNormal(d, 1 - 2 ** -32, 1, 15)).toBeCloseTo(15, 4);
  });

  it('is non-decreasing in u and always inside [min, max] (fast-check)', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }), fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }), (u, v) => {
        const [lo, hi] = u <= v ? [u, v] : [v, u];
        const x = sampleTruncLogNormal(d, lo, 1, 15);
        const y = sampleTruncLogNormal(d, hi, 1, 15);
        expect(x).toBeLessThanOrEqual(y);
        expect(x).toBeGreaterThanOrEqual(1);
        expect(y).toBeLessThanOrEqual(15);
      }),
    );
  });

  it('clamps floating-point overshoot to [min, max]', () => {
    expect(clamp(0.9999999, 1, 15)).toBe(1);
    expect(clamp(15.0000001, 1, 15)).toBe(15);
    expect(clamp(7, 1, 15)).toBe(7);
    // A sampler whose cached Φ range is slightly too wide still returns values inside the bounds.
    const wide = { ...d, cdfMin: d.cdfMin * 0.999, cdfMax: Math.min(1 - 1e-12, d.cdfMax * 1.0001) };
    expect(sampleTruncLogNormal(wide, 0, 1, 15)).toBe(1);
    expect(sampleTruncLogNormal(wide, 1 - 2 ** -32, 1, 15)).toBe(15);
  });
});
