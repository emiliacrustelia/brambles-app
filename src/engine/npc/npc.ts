// The Versus opponent (PLAN §5.1–§5.3, S18, A10–A12): presets, calibration and the per-problem
// process, implementing the C3 `NpcModel`. Pure: randomness comes only from the 'npc' stream
// state passed in, and each problem consumes exactly three uniforms (time, skip, correct).
//
// Units: avgMs, minMs, maxMs and sample times are game-time milliseconds; μ and σ are in log
// seconds, so they match the §5.3 reference table (easy/medium μ = 1.2494, hard 0.6328).
import { AppError } from '@/errors/codes';

import { NPC_AVG_MAX_SEC, NPC_AVG_MIN_SEC, NPC_AVG_STEP_SEC, NPC_PCT_STEP } from '../config';
import type { NpcConfig, NpcPreset } from '../game/types';
import type { NpcModel, NpcOutcome, NpcParams, NpcSample, RngState } from '../ports';
import { uniform } from '../rng';
import { calibrateTruncLogNormal, clamp, sampleTruncLogNormal } from './lognormal';

/** An NPC before calibration: §5.1 columns, probabilities 0–1. */
export interface NpcSpec {
  readonly avgMs: number;
  readonly minMs: number;
  readonly maxMs: number;
  readonly accuracy: number;
  readonly skip: number;
}

/** Min = avg / 4 for every preset and custom (A10). */
export const MIN_DIVISOR = 4;
/** Custom max = 4 × avg (S18). */
export const CUSTOM_MAX_FACTOR = 4;

/** §5.1 presets. */
export const NPC_PRESETS: Readonly<Record<NpcPreset, NpcSpec>> = {
  easy: { avgMs: 4000, minMs: 1000, maxMs: 15000, accuracy: 0.75, skip: 0.2 },
  medium: { avgMs: 4000, minMs: 1000, maxMs: 15000, accuracy: 0.9, skip: 0 },
  hard: { avgMs: 2000, minMs: 500, maxMs: 5000, accuracy: 0.99, skip: 0 },
};

function validPct(v: number): boolean {
  return Number.isInteger(v) && v >= 0 && v <= 100 && v % NPC_PCT_STEP === 0;
}

/** §5.1 columns for a config. Throws ASSERTION_FAILED on a custom config off the A12 grid. */
export function npcSpec(c: NpcConfig): NpcSpec {
  if (c.preset !== 'custom') {
    const p = NPC_PRESETS[c.preset];
    if (p === undefined) throw new AppError('ASSERTION_FAILED');
    return p;
  }
  const avgOk =
    Number.isFinite(c.avgSec) &&
    c.avgSec >= NPC_AVG_MIN_SEC &&
    c.avgSec <= NPC_AVG_MAX_SEC &&
    Number.isInteger(c.avgSec / NPC_AVG_STEP_SEC);
  if (!avgOk || !validPct(c.accuracyPct) || !validPct(c.skipPct)) throw new AppError('ASSERTION_FAILED');
  const avgMs = c.avgSec * 1000;
  return {
    avgMs,
    minMs: avgMs / MIN_DIVISOR,
    maxMs: avgMs * CUSTOM_MAX_FACTOR,
    accuracy: c.accuracyPct / 100,
    skip: c.skipPct / 100,
  };
}

/** Calibrated parameters for a game (§5.3 steps 1–4): computed once at START. */
export function npcParams(c: NpcConfig): NpcParams {
  const s = npcSpec(c);
  const d = calibrateTruncLogNormal(s.avgMs / 1000, s.minMs / 1000, s.maxMs / 1000);
  return {
    avgMs: s.avgMs,
    minMs: s.minMs,
    maxMs: s.maxMs,
    mu: d.mu,
    sigma: d.sigma,
    cdfMin: d.cdfMin,
    cdfMax: d.cdfMax,
    skip: s.skip,
    accuracy: s.accuracy,
  };
}

/**
 * One NPC problem (§5.2): t ~ TruncLogNormal (always drawn, skips included), then skip ~
 * Bernoulli(s), then right ~ Bernoulli(p), used only when not skipped. Exactly three uniforms.
 * The time is rounded to whole milliseconds and clamped to [minMs, maxMs].
 */
export function sampleNpcProblem(p: NpcParams, rng: RngState): { sample: NpcSample; rng: RngState } {
  const t = uniform(rng);
  const sk = uniform(t.state);
  const rt = uniform(sk.state);
  const seconds = sampleTruncLogNormal(p, t.value, p.minMs / 1000, p.maxMs / 1000);
  const timeMs = clamp(Math.round(seconds * 1000), p.minMs, p.maxMs);
  const outcome: NpcOutcome = sk.value < p.skip ? 'skipped' : rt.value < p.accuracy ? 'right' : 'wrong';
  return { sample: { timeMs, outcome }, rng: rt.state };
}

/** The real C3 NpcModel: the engine's default (A11: outcomes never depend on the fact or on k). */
export const lognormalNpc: NpcModel = {
  calibrate: npcParams,
  sample: (params, _k, rng) => sampleNpcProblem(params, rng),
};
