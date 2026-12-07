// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
//
// C3: the engine's ports to the outside world (PLAN §3.2, §5.2, §6.4). Type-only. The engine
// never reads a clock or Math.random itself: time arrives on events (`now`, `wallNow`) and
// randomness comes from the functional Rng below, whose state is plain data inside GameState.
import type { NpcConfig, Outcome } from './game/types';

/**
 * Monotonic milliseconds (§6.4). App: `performance.now()`; tests: `FakeClock` (test/fakes).
 * Used for every engine deadline: countdown, feedback, Mode 2 problem limit, game time.
 */
export interface Clock {
  now(): number;
}

/**
 * Wall-clock epoch milliseconds, `Date.now()` (§6.4). Only for `*_at` stamps and the pause cap
 * (§2.5: the monotonic clock can stop while the device sleeps).
 */
export interface WallClock {
  now(): number;
}

/** The two independent RNG streams of a game (§3.2, A11): the child's facts and the NPC. */
export type RngStream = 'child' | 'npc';

/**
 * sfc32 state: four unsigned 32-bit integers (128 bits), as plain serialisable data (§3.2).
 * Lives inside GameState so `step` stays pure and every game replays from its seed (§6.4).
 */
export interface RngState {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
}

/** One draw: the value and the advanced state. The input state is never mutated. */
export interface RngDraw<T> {
  readonly value: T;
  readonly state: RngState;
}

/**
 * Functional RNG (§3.2). Implemented in `src/engine/rng.ts` (step 03a).
 * - `seed`: splitmix32 over (game seed, stream label) gives the sfc32 state, so the 'child' and
 *   'npc' streams are independent (A11). The game seed is the random 32-bit integer stored on
 *   `game.seed`.
 * - `nextUint32`: one sfc32 output in [0, 2^32).
 * - `uniform`: one sfc32 output scaled to [0, 1). Consumes exactly one output.
 */
export interface Rng {
  seed(gameSeed: number, stream: RngStream): RngState;
  nextUint32(state: RngState): RngDraw<number>;
  uniform(state: RngState): RngDraw<number>;
}

/** NPC outcomes: never `timed_out` (§5.2). */
export type NpcOutcome = Exclude<Outcome, 'timed_out'>;

/**
 * Calibrated NPC parameters (§5.1, §5.3, A10), computed once per game and kept in GameState as
 * plain data. Probabilities are 0–1 (the config holds whole percentages).
 */
export interface NpcParams {
  readonly avgMs: number;
  readonly minMs: number;
  readonly maxMs: number;
  /** Log-space location μ (bisection, §5.3 step 3). */
  readonly mu: number;
  /** Log-space spread σ = ln(max / avg) / 2.5 (A10). */
  readonly sigma: number;
  /** Φ(α) and Φ(β) for inverse-CDF sampling (§5.3 step 4). */
  readonly cdfMin: number;
  readonly cdfMax: number;
  /** Skip rate s. */
  readonly skip: number;
  /** Accuracy when attempting, p. */
  readonly accuracy: number;
}

/** One NPC problem (§5.2): its duration t_k in game-time ms and its outcome. */
export interface NpcSample {
  readonly timeMs: number;
  readonly outcome: NpcOutcome;
}

/**
 * The NPC per-problem process (§5.2, §5.3). The real model lives in `src/engine/npc/` (step 04);
 * tests inject `ScriptedNpcModel` (test/fakes) through `EngineDeps` (C1).
 * - `calibrate`: once per game (§5.3 steps 1–4).
 * - `sample`: NPC problem `k` (0-based). Draws t_k (always, skips included), then skip, then
 *   right, consuming exactly three uniforms from the 'npc' stream whatever the outcome, so the
 *   stream stays aligned (§5.2).
 */
export interface NpcModel {
  calibrate(npc: NpcConfig): NpcParams;
  sample(params: NpcParams, k: number, rng: RngState): { sample: NpcSample; rng: RngState };
}
