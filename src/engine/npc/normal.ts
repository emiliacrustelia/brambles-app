// Standard normal CDF and its inverse in double precision (PLAN §5.3). Pure functions.
//
// erfc: W. J. Cody, "Rational Chebyshev approximations for the error function", Math. Comp. 23
// (1969), as in his CALERF routine (netlib specfun): three ranges |x| ≤ 0.46875, ≤ 4 and > 4,
// relative error near 1e-16 across the range.
// Φ⁻¹: P. J. Acklam's rational approximation (relative error 1.15e-9) refined by one Halley step
// against Φ, which brings it to near machine precision.

const SQRT2 = Math.SQRT2;
const SQRT_2PI = 2.5066282746310002; // √(2π)
const ONE_OVER_SQRT_PI = 0.5641895835477563; // 1/√π

// Cody: erf on |x| ≤ 0.46875.
const A = [3.1611237438705656, 113.864154151050156, 377.485237685302021, 3209.37758913846947, 0.185777706184603153];
const B = [23.6012909523441209, 244.024637934444173, 1282.61652607737228, 2844.23683343917062];
// Cody: erfc on 0.46875 < |x| ≤ 4.
const C = [
  0.564188496988670089, 8.88314979438837594, 66.1191906371416295, 298.635138197400131, 881.95222124176909,
  1712.04761263407058, 2051.07837782607147, 1230.33935479799725, 2.15311535474403846e-8,
];
const D = [
  15.7449261107098347, 117.693950891312499, 537.181101862009858, 1621.38957456669019, 3290.79923573345963,
  4362.61909014324716, 3439.36767414372164, 1230.33935480374942,
];
// Cody: erfc on |x| > 4.
const P = [0.305326634961232344, 0.360344899949804439, 0.125781726111229246, 0.0160837851487422766, 6.58749161529837803e-4, 0.0163153871373020978];
const Q = [2.56852019228982242, 1.87295284992346725, 0.527905102951428412, 0.0605183413124413191, 0.00233520497626869185];

const THRESH = 0.46875;
/** Below this |x|, x² underflows relative to 1 in the small-range polynomial. */
const XSMALL = 1.11e-16;
/** erfc(x) underflows to 0 above this. */
const XBIG = 26.543;

/** exp(−y²) without the cancellation of squaring y directly: split y at a multiple of 1/16. */
function expMinusSquare(y: number): number {
  const ysq = Math.trunc(y * 16) / 16;
  const del = (y - ysq) * (y + ysq);
  return Math.exp(-ysq * ysq) * Math.exp(-del);
}

/** Complementary error function erfc(x) = 1 − erf(x) (Cody). NaN in, NaN out. */
export function erfc(x: number): number {
  if (Number.isNaN(x)) return NaN;
  const y = Math.abs(x);
  if (y <= THRESH) {
    const ysq = y > XSMALL ? y * y : 0;
    let num = A[4] * ysq;
    let den = ysq;
    for (let i = 0; i < 3; i++) {
      num = (num + A[i]) * ysq;
      den = (den + B[i]) * ysq;
    }
    return 1 - (x * (num + A[3])) / (den + B[3]);
  }
  let r: number;
  if (y <= 4) {
    let num = C[8] * y;
    let den = y;
    for (let i = 0; i < 7; i++) {
      num = (num + C[i]) * y;
      den = (den + D[i]) * y;
    }
    r = expMinusSquare(y) * ((num + C[7]) / (den + D[7]));
  } else if (y >= XBIG) {
    r = 0;
  } else {
    const ysq = 1 / (y * y);
    let num = P[5] * ysq;
    let den = ysq;
    for (let i = 0; i < 4; i++) {
      num = (num + P[i]) * ysq;
      den = (den + Q[i]) * ysq;
    }
    const s = (ysq * (num + P[4])) / (den + Q[4]);
    r = expMinusSquare(y) * ((ONE_OVER_SQRT_PI - s) / y);
  }
  return x < 0 ? 2 - r : r;
}

/** Standard normal CDF Φ(x) = erfc(−x/√2)/2. Accurate relative to its value in both tails. */
export function normalCdf(x: number): number {
  return 0.5 * erfc(-x / SQRT2);
}

/**
 * Φ(hi) − Φ(lo) for lo ≤ hi without cancellation: when both lie in the upper tail the
 * difference is taken between upper-tail probabilities, which are small and exact-ish.
 */
export function normalInterval(lo: number, hi: number): number {
  return lo > 0 ? normalCdf(-lo) - normalCdf(-hi) : normalCdf(hi) - normalCdf(lo);
}

// Acklam's coefficients.
const AA = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
const BB = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
const CC = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
const DD = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
const P_LOW = 0.02425;

function acklamTail(q: number): number {
  return (
    (((((CC[0] * q + CC[1]) * q + CC[2]) * q + CC[3]) * q + CC[4]) * q + CC[5]) /
    ((((DD[0] * q + DD[1]) * q + DD[2]) * q + DD[3]) * q + 1)
  );
}

/** Acklam's approximation alone (relative error about 1.15e-9). p must lie in (0, 1). */
export function acklam(p: number): number {
  if (p < P_LOW) return acklamTail(Math.sqrt(-2 * Math.log(p)));
  if (p > 1 - P_LOW) return -acklamTail(Math.sqrt(-2 * Math.log1p(-p)));
  const q = p - 0.5;
  const r = q * q;
  return (
    ((((((AA[0] * r + AA[1]) * r + AA[2]) * r + AA[3]) * r + AA[4]) * r + AA[5]) * q) /
    (((((BB[0] * r + BB[1]) * r + BB[2]) * r + BB[3]) * r + BB[4]) * r + 1)
  );
}

/**
 * Inverse standard normal CDF Φ⁻¹(p): Acklam plus one Halley step. 0 → −∞, 1 → +∞, outside
 * [0, 1] or NaN → NaN. Above 0.5 the residual Φ(x) − p is formed as (1 − p) − Φ(−x): 1 − p is
 * exact there (Sterbenz), so the upper tail keeps the same relative accuracy as the lower.
 */
export function normalQuantile(p: number): number {
  if (!(p >= 0 && p <= 1)) return NaN;
  if (p === 0) return -Infinity;
  if (p === 1) return Infinity;
  const x = acklam(p);
  const e = p > 0.5 ? 1 - p - normalCdf(-x) : normalCdf(x) - p;
  const u = e * SQRT_2PI * Math.exp((x * x) / 2);
  // exp(x²/2) overflows only for subnormal p (|x| > 37.6); keep Acklam's value there.
  if (!Number.isFinite(u)) return x;
  return x - u / (1 + (x * u) / 2);
}
