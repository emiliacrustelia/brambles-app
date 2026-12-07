// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
//
// C2: the fact selector shared by the shuffle bag (Practice focus Off, §3.2) and the adaptive
// selector (Gentle and Strong, §4.3, Increment 2), so the reducer does not care which runs
// (§4.8). Type-only. Every method is pure: it takes the selector's plain-data state and returns
// a new one; nothing is mutated, so GameState stays serialisable and `step` stays pure (§6.4).
import type { RngState } from './ports';
import type { FactId, GameConfig, Op, Outcome, PickReason } from './game/types';

/** Which implementation a game uses: 'bag' for focus 'off', 'adaptive' otherwise (A25). */
export type SelectorKind = 'bag' | 'adaptive';

/**
 * Raw Q9 row (§4.8): one of the last 10 attempts of a fact, for one operation. Column names are
 * the SQL's, so the snapshot is exactly what the query returned. `after_countdown` is 0 or 1.
 */
export interface FactAttemptRow {
  readonly fact_row: number;
  readonly fact_col: number;
  readonly id: number;
  readonly outcome: Outcome;
  readonly response_ms: number;
  readonly first_key_ms: number | null;
  readonly key_presses: number;
  readonly after_countdown: 0 | 1;
  readonly created_at: number;
}

/** Raw Q10 row (§4.8): one of the last 200 right answers of an operation (pace baseline). */
export interface PaceRow {
  readonly id: number;
  readonly fact_row: number;
  readonly fact_col: number;
  readonly response_ms: number;
  readonly first_key_ms: number | null;
  readonly key_presses: number;
  readonly after_countdown: 0 | 1;
}

/**
 * The fact-stats snapshot passed to `createGame` (§4.8 "Snapshot and replay"). The session store
 * runs Q9 and Q10 once per chosen operation before the countdown. It is a pure function of the
 * attempts stored before the game's first attempt and of `game.started_at`, so every game
 * replays from the database. On focus 'off' (the bag) the rows are unused and may be empty.
 */
export interface FactStatsSnapshot {
  /** `game.started_at` (wall-clock epoch ms): the one wall-clock input for spacing (§4.8). */
  readonly startedAt: number;
  /** Rows per chosen operation; an operation that was not chosen is absent. */
  readonly byOp: Readonly<Partial<Record<Op, { readonly facts: readonly FactAttemptRow[]; readonly pace: readonly PaceRow[] }>>>;
}

/** What `record()` learns about a scored problem (§4.3 `record(g, f, a)`, §4.2 inputs). */
export interface AttemptTiming {
  readonly outcome: Outcome;
  readonly responseMs: number;
  readonly firstKeyMs: number | null;
  readonly keyPresses: number;
  readonly afterCountdown: boolean;
}

/** A pick (§4.3): the fact and why it was chosen (stored as `attempt.pick`). */
export interface SelectorPick {
  readonly fact: FactId;
  readonly reason: PickReason;
}

/** Context for one pick. */
export interface PickContext {
  /** 1-based number of the problem this pick will become (`attempt.seq`). */
  readonly seq: number;
  /** True for the first problem after a 3-2-1 (game start or resume): warm-up after resume, §4.4. */
  readonly afterCountdown: boolean;
}

/** Inputs to build a selector's state at `createGame`. */
export interface SelectorInit {
  readonly config: GameConfig;
  readonly stats: FactStatsSnapshot;
  /** The 'child' stream (§3.2); the bag's first Fisher–Yates shuffle draws from it. */
  readonly rng: RngState;
}

/**
 * The selector (§4.8). `S` is the implementation's plain-data state.
 * - `init`: build the state for a new game (pool from `config.ops`, §3.2 step 1).
 * - `pick`: choose the next fact; runs when feedback starts, never on a keypress (§4.4, §4.8).
 * - `record`: a scored problem (right, wrong, skipped or timed out); O(1) (§4.8).
 * - `void`: a pause voided the problem on screen (A6): the bag reinserts the fact at a random
 *   position in the remaining bag (§3.2 step 4); the adaptive selector counts it as not shown
 *   and keeps any forced slot it held due (§4.3).
 * Draws use the 'child' stream only; the 'npc' stream is never touched (§4.8).
 */
export interface Selector<S = unknown> {
  readonly kind: SelectorKind;
  init(input: SelectorInit): { state: S; rng: RngState };
  pick(state: S, ctx: PickContext, rng: RngState): { pick: SelectorPick; state: S; rng: RngState };
  record(state: S, fact: FactId, timing: AttemptTiming): S;
  void(state: S, fact: FactId, rng: RngState): { state: S; rng: RngState };
}
