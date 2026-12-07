// Truncated log-normal: calibration and inverse-CDF sampling (PLAN §5.3, A10). Pure functions in
// whatever time unit the caller uses (the NPC uses seconds, so μ matches the §5.3 table).
import { AppError } from '@/errors/codes';

import { normalCdf, normalInterval, normalQuantile } from './normal';

/** σ = ln(max / avg) / 2.5: the max sits about 2.5σ above the average in log space (A10). */
export const SIGMA_DIVISOR = 2.5;
/** Bisection stops when |m(μ) − avg| < 1e-9 · avg (§5.3 step 3) … */
export const MEAN_REL_TOL = 1e-9;
/** … or after 100 iterations. */
export const MAX_ITERATIONS = 100;
/** The bisection bracket is [a − 6σ, b + 6σ]. */
const BRACKET_SIGMAS = 6;

/** Cached calibration (§5.3 step 4), all plain data. */
export interface TruncLogNormal {
  readonly min: number;
  readonly max: number;
  readonly mu: number;
  readonly sigma: number;
  /** α = (ln min − μ)/σ and β = (ln max − μ)/σ. */
  readonly alpha: number;
  readonly beta: number;
  /** Φ(α) and Φ(β). */
  readonly cdfMin: number;
  readonly cdfMax: number;
  /** Bisection steps used (diagnostic). */
  readonly iterations: number;
}

/** σ from the average and the max (A10). */
export function sigmaFor(avg: number, max: number): number {
  return Math.log(max / avg) / SIGMA_DIVISOR;
}

/**
 * Mean of X = e^Y with Y ~ Normal(μ, σ²) truncated to [a, b] (§5.3):
 * e^{μ + σ²/2} · (Φ(β − σ) − Φ(α − σ)) / (Φ(β) − Φ(α)).
 */
export function truncatedMean(mu: number, sigma: number, a: number, b: number): number {
  const alpha = (a - mu) / sigma;
  const beta = (b - mu) / sigma;
  return (Math.exp(mu + (sigma * sigma) / 2) * normalInterval(alpha - sigma, beta - sigma)) / normalInterval(alpha, beta);
}

/**
 * Calibrates a truncated log-normal on [min, max] whose post-truncation mean is `avg` (§5.3
 * steps 1–4). Throws ASSERTION_FAILED unless 0 < min < avg < max (all finite).
 */
export function calibrateTruncLogNormal(avg: number, min: number, max: number): TruncLogNormal {
  if (!(Number.isFinite(max) && min > 0 && min < avg && avg < max)) throw new AppError('ASSERTION_FAILED');
  const sigma = sigmaFor(avg, max);
  const a = Math.log(min);
  const b = Math.log(max);
  // m(μ) is continuous and strictly increasing, so bisection on the bracket converges.
  let lo = a - BRACKET_SIGMAS * sigma;
  let hi = b + BRACKET_SIGMAS * sigma;
  let mu = (lo + hi) / 2;
  let iterations = 0;
  while (iterations < MAX_ITERATIONS) {
    iterations++;
    mu = (lo + hi) / 2;
    const m = truncatedMean(mu, sigma, a, b);
    if (Math.abs(m - avg) < MEAN_REL_TOL * avg) break;
    if (m < avg) lo = mu;
    else hi = mu;
  }
  const alpha = (a - mu) / sigma;
  const beta = (b - mu) / sigma;
  return { min, max, mu, sigma, alpha, beta, cdfMin: normalCdf(alpha), cdfMax: normalCdf(beta), iterations };
}

/** The fields sampling needs (a subset of TruncLogNormal and of the engine's NpcParams). */
export interface TruncLogNormalSampler {
  readonly mu: number;
  readonly sigma: number;
  readonly cdfMin: number;
  readonly cdfMax: number;
}

/**
 * Inverse-CDF sample from one uniform u ∈ [0, 1) (§5.3): p = Φ(α) + u · (Φ(β) − Φ(α)),
 * X = exp(μ + σ · Φ⁻¹(p)), clamped to [min, max] to absorb floating-point error.
 */
export function sampleTruncLogNormal(d: TruncLogNormalSampler, u: number, min: number, max: number): number {
  const p = d.cdfMin + u * (d.cdfMax - d.cdfMin);
  return clamp(Math.exp(d.mu + d.sigma * normalQuantile(p)), min, max);
}

export function clamp(x: number, min: number, max: number): number {
  return x < min ? min : x > max ? max : x;
}
