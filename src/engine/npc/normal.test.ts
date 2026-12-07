// Φ and Φ⁻¹ against reference values to 1e-12 (PLAN §5.3, §5.5). References: mpmath at 50
// digits (ncdf, erfc; Φ⁻¹ by root finding on the exact double input), run 2026-12-07.
import * as fc from 'fast-check';

import { acklam, erfc, normalCdf, normalInterval, normalQuantile } from './normal';

const TOL = 1e-12;

/** |got − want| ≤ 1e-12, and additionally within 1e-12 relative when the value is tiny. */
function expectClose(got: number, want: number): void {
  expect(Math.abs(got - want)).toBeLessThanOrEqual(TOL);
  if (want !== 0 && Math.abs(want) < 1) expect(Math.abs(got - want) / Math.abs(want)).toBeLessThanOrEqual(TOL);
}

// prettier-ignore
const ERFC: [number, number][] = [
  [-3.0, 1.9999779095030014146],
  [-1.5, 1.9661051464753107271],
  [-0.5, 1.5204998778130465377],
  [-0.46875, 1.4926134732179379916],
  [-0.2, 1.2227025892104784662],
  [0.0, 1.0],
  [1e-17, 0.99999999999999998872],
  [0.1, 0.8875370839817151016],
  [0.3, 0.67137324054087258381],
  [0.46875, 0.50738652678206200841],
  [0.47, 0.50625494911391788759],
  [0.9, 0.20309178757716786034],
  [1.5, 0.033894853524689272933],
  [2.5, 0.00040695201744495893956],
  [3.9, 3.4792248597231767129e-8],
  [4.0, 1.5417257900280018852e-8],
  [4.01, 1.4196939421371051173e-8],
  [5.5, 7.3578479179743980631e-15],
  [10.0, 2.088487583762544757e-45],
  [20.0, 5.3958656116079009289e-176],
  [26.0, 5.6631924088561428465e-296],
];

// prettier-ignore
const PHI: [number, number][] = [
  [-37.0, 5.7255712225245768227e-300],
  [-20.0, 2.7536241186062336951e-89],
  [-10.0, 7.619853024160526066e-24],
  [-8.5, 9.4795348222033183542e-18],
  [-6.0, 9.865876450376981407e-10],
  [-5.0, 2.8665157187919391167e-7],
  [-4.2, 0.000013345749015906327883],
  [-3.1, 0.00096760321321835660196],
  [-2.36, 0.009137467530572674001],
  [-1.5, 0.066807201268858066004],
  [-0.663, 0.25366527703861649795],
  [-0.3, 0.38208857781104736693],
  [-1e-9, 0.4999999996010577196],
  [0.0, 0.5],
  [1e-9, 0.5000000003989422804],
  [0.25, 0.59870632568292372424],
  [0.5, 0.69146246127401310364],
  [0.6629, 0.74630269913176323432],
  [1.0, 0.84134474606854294859],
  [1.96, 0.97500210485177956379],
  [2.7589, 0.99710018603913272704],
  [3.5, 0.99976737092096447496],
  [5.6, 0.99999998928240974169],
  [6.0, 0.99999999901341235496],
  [8.2, 0.99999999999999987981],
  [9.0, 0.99999999999999999989],
];

// prettier-ignore
const PHI_INV: [number, number][] = [
  [1e-300, -37.047096299361199237],
  [1e-100, -21.273453560965324294],
  [1e-20, -9.2623400897984075796],
  [1e-12, -7.0344838253011319326],
  [1e-9, -5.9978070150076868614],
  [1e-6, -4.7534243088228989573],
  [0.001, -3.0902323061678135354],
  [0.01, -2.3263478740408410931],
  [0.02425, -1.9729610513118848376],
  [0.025, -1.9599639845400542118],
  [0.05, -1.644853626951472688],
  [0.1, -1.2815515655446004353],
  [0.25, -0.6744897501960817432],
  [0.4, -0.25334710313579974132],
  [0.5, 0.0],
  [0.6, 0.25334710313579974132],
  [0.75, 0.6744897501960817432],
  [0.9, 1.2815515655446005935],
  [0.95, 1.6448536269514722843],
  [0.975, 1.9599639845400538556],
  [0.97575, 1.9729610513118849594],
  [0.99, 2.3263478740408407676],
  [0.999, 3.0902323061678132778],
  [0.999999, 4.7534243088170877657],
  [0.9999999999, 6.3613408896974218642],
];

describe('erfc (Cody)', () => {
  it.each(ERFC)('erfc(%p) = %p to 1e-12', (x, want) => expectClose(erfc(x), want));

  it('underflows to 0 far in the tail, is 2 far in the other, and passes NaN through', () => {
    expect(erfc(27)).toBe(0);
    expect(erfc(Infinity)).toBe(0);
    expect(erfc(-27)).toBe(2);
    expect(erfc(-Infinity)).toBe(2);
    expect(erfc(NaN)).toBeNaN();
  });
});

describe('Φ', () => {
  it.each(PHI)('Φ(%p) = %p to 1e-12', (x, want) => expectClose(normalCdf(x), want));

  it('Φ(x) + Φ(−x) = 1 and Φ is non-decreasing (fast-check)', () => {
    fc.assert(
      fc.property(fc.double({ min: -40, max: 40, noNaN: true }), fc.double({ min: 0, max: 5, noNaN: true }), (x, d) => {
        expect(Math.abs(normalCdf(x) + normalCdf(-x) - 1)).toBeLessThan(1e-15);
        expect(normalCdf(x + d)).toBeGreaterThanOrEqual(normalCdf(x));
      }),
    );
  });

  it('normalInterval equals Φ(hi) − Φ(lo), and stays accurate when both lie in the upper tail', () => {
    expect(normalInterval(-1, 1)).toBeCloseTo(0.6826894921370859, 15);
    // Φ(7) − Φ(6) computed naively loses about 7 digits; the reference is mpmath.
    const want = 9.853078324938123057e-10;
    expect(Math.abs(normalInterval(6, 7) - want) / want).toBeLessThan(1e-12);
  });
});

describe('Φ⁻¹ (Acklam + one Halley step)', () => {
  it.each(PHI_INV)('Φ⁻¹(%p) = %p to 1e-12', (p, want) => {
    expect(Math.abs(normalQuantile(p) - want)).toBeLessThanOrEqual(TOL);
  });

  it('edges: 0 → −∞, 1 → +∞, outside [0, 1] or NaN → NaN', () => {
    expect(normalQuantile(0)).toBe(-Infinity);
    expect(normalQuantile(1)).toBe(Infinity);
    expect(normalQuantile(-0.1)).toBeNaN();
    expect(normalQuantile(1.1)).toBeNaN();
    expect(normalQuantile(NaN)).toBeNaN();
  });

  it('keeps the Acklam value where the Halley step cannot be formed (subnormal p)', () => {
    const p = 1e-320;
    expect(normalQuantile(p)).toBe(acklam(p));
    expect(normalQuantile(p)).toBeCloseTo(-38.2, 0);
  });

  it('Acklam alone is within its published 1.15e-9 relative error; the refinement improves it (fast-check)', () => {
    fc.assert(
      fc.property(fc.double({ min: 1e-12, max: 1 - 1e-12, noNaN: true }), (p) => {
        const x = normalQuantile(p);
        if (x !== 0) expect(Math.abs(acklam(p) - x) / Math.abs(x)).toBeLessThan(1.2e-9);
      }),
    );
  });

  it('Φ(Φ⁻¹(p)) = p to near machine precision (fast-check)', () => {
    // Rounding x to a double moves the tail probability by about x² · 1e-16 relative (dΦ/Φ ≈
    // |x| dx), so the tolerance scales with x² in the tails: conditioning, not algorithm error.
    fc.assert(
      fc.property(fc.double({ min: 1e-300, max: 1, noNaN: true, maxExcluded: true }), (p) => {
        const x = normalQuantile(p);
        const tol = 1e-14 * Math.max(1, x * x);
        if (p <= 0.5) expect(Math.abs(normalCdf(x) - p) / p).toBeLessThan(tol);
        else expect(Math.abs(normalCdf(-x) - (1 - p)) / (1 - p)).toBeLessThan(tol);
      }),
      { numRuns: 1000 },
    );
  });

  it('Φ⁻¹(Φ(x)) = x in the lower half, where Φ(x) keeps full precision (fast-check)', () => {
    fc.assert(
      fc.property(fc.double({ min: -37, max: 0, noNaN: true }), (x) => {
        expect(Math.abs(normalQuantile(normalCdf(x)) - x)).toBeLessThan(1e-12);
      }),
    );
  });

  it('is antisymmetric to 1e-12: Φ⁻¹(1 − p) = −Φ⁻¹(p) when 1 − p is exact (fast-check)', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.001, max: 0.5, noNaN: true }), (p) => {
        expect(Math.abs(normalQuantile(1 - p) + normalQuantile(1 - (1 - p)))).toBeLessThan(1e-12);
      }),
    );
  });
});
