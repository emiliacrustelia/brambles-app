// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
//
// C1: engine types (PLAN §2.1–§2.7, §3.1, §4.8, §5.4, §6.4, §7.4). Type-only apart from
// RULES_VERSION. The functions declared here as types (CreateGame, Step, View, ConfigKey,
// ValidateConfig) are implemented in step 03a: `src/engine/config.ts` (configKey,
// validateConfig; it re-exports RULES_VERSION from here), `src/engine/game/step.ts` (createGame,
// step) and `src/engine/game/selectors.ts` (view). Version v2 (2026-12-07): optional `wallNow` on
// `view` and `PauseView.overCap` (CR1); NPC set up at START documented (CR2). Version v3
// (2026-12-13): RULES_VERSION 2 for the adaptive selector change (developer decision 2026-12-13).
import type { NpcModel, NpcOutcome, NpcParams, RngState } from '../ports';
import type { FactStatsSnapshot, SelectorKind, SelectorPick } from '../selector';

/**
 * Rules version (§2.6, §6.4). Joins every config key and is written to every game row. Bump it
 * for any scoring change or any change to the selector defaults (§4.6, A29).
 *
 * 2: paused introduction and the real-introduction coverage floor in the adaptive selector
 * (§4.3, §4.4, §4.7; developer decision 2026-12-13). Global, so Off setups get new keys too.
 * Rows stored under an earlier version stay valid: cards keep their key (a card's games use the
 * current key), games keep theirs, and records compare only within one key.
 */
export const RULES_VERSION = 2;

// ------------------------------------------------------------------------------- basics

/** §3.1. */
export type Op = 'add' | 'sub' | 'mul' | 'div';

/** A keypad digit (§2.1). */
export type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** §2.1 outcome, stored as `attempt.outcome`. Dropped and voided problems are never stored (A6, A8). */
export type Outcome = 'right' | 'wrong' | 'skipped' | 'timed_out';

/** §2.1 points: right +3, skipped or timed out 0, wrong −1 (S11). */
export type Points = 3 | 0 | -1;

/** Why a fact was picked: exactly the §7.1 `attempt.pick` CHECK set (§4.3, §4.8). */
export type PickReason =
  | 'bag'
  | 'warmup'
  | 'confidence'
  | 'retry'
  | 'rehearsal'
  | 'struggling'
  | 'learning'
  | 'known'
  | 'new';

/** §2.2–§2.4, A1. */
export type Mode = 'sprint' | 'countdown' | 'versus';

/** Practice focus (§4.5, A25). Off = shuffle bag; Gentle (default) and Strong = adaptive. */
export type Focus = 'off' | 'gentle' | 'strong';

// ------------------------------------------------------------------------------- config

/** NPC presets (§5.1). */
export type NpcPreset = 'easy' | 'medium' | 'hard';

/**
 * NPC difficulty (§2.4, §5.1, S18, A12). Custom: accuracy and skip 0–100 in steps of 5 (whole
 * percentages), average 1–10 s in 0.5 s steps; min = avg / 4, max = 4 × avg (A10).
 */
export type NpcConfig =
  | { readonly preset: NpcPreset }
  | { readonly preset: 'custom'; readonly accuracyPct: number; readonly skipPct: number; readonly avgSec: number };

interface GameConfigBase {
  /** Any non-empty subset (S8), in any order; configKey orders it add, sub, mul, div (§2.6). */
  readonly ops: readonly Op[];
  readonly focus: Focus;
}

/** Mode 1 (§2.2, S15): durationSec ∈ {180, 240, …, 600}, default 180. */
export interface SprintConfig extends GameConfigBase {
  readonly mode: 'sprint';
  readonly durationSec: number;
}

/** Mode 2 (§2.3, S15): perProblemSec ∈ {2, …, 20}, default 5; always 20 problems. */
export interface CountdownConfig extends GameConfigBase {
  readonly mode: 'countdown';
  readonly perProblemSec: number;
}

/** Mode 3 (§2.4): fixed 300 s. */
export interface VersusConfig extends GameConfigBase {
  readonly mode: 'versus';
  readonly npc: NpcConfig;
}

/**
 * A game's settings (§2.6), stored as validated JSON in `game_card.config_json` and
 * `game.config_json` (§7.1). Field names are exactly those the §2.6 configKey code uses.
 */
export type GameConfig = SprintConfig | CountdownConfig | VersusConfig;

/** Which field failed validation (§2.6, §7.5 restore check 4). */
export type ConfigErrorField = 'shape' | 'mode' | 'durationSec' | 'perProblemSec' | 'npc' | 'focus' | 'ops';

export type ConfigValidation =
  | { readonly ok: true; readonly config: GameConfig }
  | { readonly ok: false; readonly field: ConfigErrorField };

// ------------------------------------------------------------------------------- facts

/** §3.1: (op, row, col) with the displayed `left op right = answer` derived by makeFact. */
export interface Fact {
  op: Op;
  row: number;
  col: number;
  left: number;
  right: number;
  answer: number;
}

/** `${op}:${row}:${col}`, as built by §3.1 `factId`. */
export type FactId = `${Op}:${number}:${number}`;

/**
 * Familiarity of one heat-map cell (§7.4, S19, A14). Declared here because the engine's
 * `familiarity.ts` (Increment 2) returns it and `<HeatMapCell>` (C7) renders it.
 */
export type CellStatus =
  | { kind: 'na' }
  | { kind: 'notTried'; n: number }
  | { kind: 'unreliable'; n: number; misses: number }
  | { kind: 'known'; level: 1 | 2 | 3 | 4 | 5; medianMs: number; n: number };

// ------------------------------------------------------------------------------- events and effects

/** §2.7 exactly. Every event carries `now` from the injected monotonic clock. */
export type EngineEvent =
  | { type: 'START'; now: number }
  | { type: 'DIGIT'; digit: Digit; now: number }
  | { type: 'BACKSPACE'; now: number }
  | { type: 'SUBMIT'; now: number }
  | { type: 'SKIP'; now: number }
  | { type: 'CONTINUE'; now: number } // tap to end feedback early (after 0.5 s)
  | { type: 'WAKE'; now: number } // timer wake-up: only processes due deadlines
  | { type: 'PAUSE'; now: number; wallNow: number }
  | { type: 'RESUME'; now: number; wallNow: number }
  | { type: 'END'; now: number; wallNow: number };

/** Why a game was abandoned by the engine (§2.5, A7). `killed` is set only by the startup sweep. */
export type EngineAbandonReason = 'user' | 'pause_cap';

/** §2.7 exactly. The session store's effect runner executes them (C6). */
export type Effect =
  | { type: 'persistAttempt'; attempt: AttemptRecord }
  | { type: 'finishGame'; summary: GameSummary }
  | { type: 'abandonGame'; reason: EngineAbandonReason }
  | { type: 'feedback'; kind: Outcome } // sound/haptic hooks
  | { type: 'scheduleWake'; atNow: number }; // earliest next deadline, monotonic ms

/**
 * One scored problem, with one field per engine-known `attempt` column (§7.1, §4.8, A5, A30).
 * The repository adds `game_id`, `profile_id` and `created_at` (wall clock) when it writes it.
 */
export interface AttemptRecord {
  /** 1-based within the game. */
  readonly seq: number;
  readonly op: Op;
  readonly factRow: number;
  readonly factCol: number;
  readonly leftOperand: number;
  readonly rightOperand: number;
  readonly correctAnswer: number;
  /** NULL when skipped or timed out. */
  readonly givenAnswer: number | null;
  readonly outcome: Outcome;
  readonly points: Points;
  /** Game time when shown (ms). */
  readonly shownAtMs: number;
  /** Shown → ✓ or Skip; equals the limit L for timed out (A5). */
  readonly responseMs: number;
  /** Shown → first key press; null if no key was pressed (§4.2). */
  readonly firstKeyMs: number | null;
  /** Digits, ⌫ and ✓. */
  readonly keyPresses: number;
  /** First problem after a 3-2-1. */
  readonly afterCountdown: boolean;
  readonly pick: PickReason;
}

export type VersusResult = 'win' | 'loss' | 'tie';

/** NPC totals written on the game row (§5.4 "Storage"). */
export interface NpcTotals {
  readonly score: number;
  readonly right: number;
  readonly wrong: number;
  readonly skipped: number;
}

/**
 * Fields written when a game completes (§2.6 step 3). The repository adds `ended_at` (wall
 * clock), `prev_best` and `record_state` (Q5, A13) in the same transaction.
 */
export interface GameSummary {
  /** 3 × right − wrong; equals SUM(attempt.points) (A23). */
  readonly score: number;
  /** Game time used, answering only (A4). */
  readonly gameMs: number;
  /** Wall-clock pause total (§2.5). */
  readonly pausedMs: number;
  /** Versus only; null otherwise. */
  readonly npc: NpcTotals | null;
  /** Versus only; null otherwise. */
  readonly versusResult: VersusResult | null;
}

// ------------------------------------------------------------------------------- state

/** §2.7 states. */
export type Phase = 'ready' | 'countdown' | 'answering' | 'feedback' | 'paused' | 'finished' | 'abandoned';

/** Options resolved outside the engine at game creation. */
export interface GameOptions {
  /**
   * The resolved theme's `motion.wrongAnswerHoldMs` (1.2–1.5 s): feedback hold for wrong,
   * skipped and timed out. It never changes a score (A4, §9.4).
   */
  readonly wrongAnswerHoldMs: number;
}

/** `createGame` ids (§6.5): the game row id and its stored seed (§3.2). */
export interface GameIds {
  readonly gameId: number;
  readonly seed: number;
}

/** The problem on screen. Monotonic timestamps, never tick counters (§6.4). */
export interface CurrentProblem {
  readonly seq: number;
  readonly fact: Fact;
  readonly pick: PickReason;
  /** Monotonic ms when shown (Mode 2 deadline = shownAtNow + L, §2.7). */
  readonly shownAtNow: number;
  /** Game time when shown (`attempt.shown_at_ms`). */
  readonly shownAtGameMs: number;
  readonly firstKeyAtNow: number | null;
  readonly keyPresses: number;
  readonly afterCountdown: boolean;
}

/** Feedback after a scored problem (§2.1, A4). */
export interface FeedbackState {
  readonly outcome: Outcome;
  readonly points: Points;
  readonly correctAnswer: number;
  readonly givenAnswer: number | null;
  /** Monotonic ms. Ends at 400 ms (right) or wrongAnswerHoldMs; CONTINUE allowed after 500 ms. */
  readonly startedAtNow: number;
  readonly endsAtNow: number;
}

/** NPC state (§5.4) plus its stream and calibration, all plain data. */
export interface NpcState {
  /** Game-time ms of the next NPC event; outcomes with nextAt ≤ min(T, 300 000) apply in order. */
  readonly nextAt: number;
  /** NPC problems drawn so far. */
  readonly k: number;
  readonly score: number;
  readonly right: number;
  readonly wrong: number;
  readonly skipped: number;
  /** Outcome that applies at `nextAt`. */
  readonly nextOutcome: NpcOutcome | null;
  readonly params: NpcParams;
  readonly rng: RngState;
}

/**
 * The whole live game as plain serialisable data (§6.4): config, timestamps, selector and RNG
 * state, so `step(state, event)` is pure and any game replays from (config, seed, snapshot,
 * events). UI code reads it only through `view()`.
 */
export interface GameState {
  readonly rulesVersion: number;
  readonly config: GameConfig;
  readonly gameId: number;
  readonly seed: number;
  readonly options: GameOptions;
  /** `stats.startedAt` (§4.8). */
  readonly startedAt: number;
  readonly phase: Phase;
  /** The phase a pause interrupted (§2.7: countdown, answering or feedback). */
  readonly pausedFrom: 'countdown' | 'answering' | 'feedback' | null;
  /** Monotonic ms when the current 3-2-1 ends (3 s, outside game time, §2.1). */
  readonly countdownEndsAtNow: number | null;
  /** Digits typed so far, at most 3, no leading 0 (§2.1). */
  readonly entry: string;
  readonly problem: CurrentProblem | null;
  readonly feedback: FeedbackState | null;
  /** The next pick, made when feedback starts (§4.4, §4.8). */
  readonly nextPick: SelectorPick | null;
  /** True when the next problem shown is the first after a 3-2-1. */
  readonly nextAfterCountdown: boolean;
  /** Game time accumulated before the current answering segment (A4). */
  readonly gameMsBefore: number;
  /** Monotonic ms when the current answering segment started; null outside Answering. */
  readonly segmentStartNow: number | null;
  /** Last scored seq (20 ends Mode 2). */
  readonly seq: number;
  readonly score: number;
  readonly right: number;
  readonly wrong: number;
  readonly skipped: number;
  readonly timedOut: number;
  /** Wall-clock pause total so far; negative deltas count as 0 (§2.5). */
  readonly pausedWallMs: number;
  readonly pauseStartedWall: number | null;
  readonly abandonReason: EngineAbandonReason | null;
  readonly childRng: RngState;
  readonly selector: { readonly kind: SelectorKind; readonly state: unknown };
  /**
   * Versus only, and set up at START (§2.7, §5.4): null in every mode while the phase is
   * 'ready', so the NPC's first event is sampled on the game clock that START begins. Always
   * null outside Versus. Before START, `view` reports Versus as `npc: { score: 0, leader: 'tie' }`
   * (the child's score is also 0 in 'ready').
   */
  readonly npc: NpcState | null;
}

/** Live leader for the Versus scoreboard (§2.4: accent plus an "ahead" chevron). */
export type Leader = 'you' | 'npc' | 'tie';

/**
 * Pause-cap read model (§2.5, §2.7 "Paused → Abandoned: pause cap exceeded"). Lets the pause
 * screen show "This game was paused for a long time, so it won't be scored" before the child
 * taps Resume. Display only: the engine still decides the cap on RESUME (abandon with
 * 'pause_cap'), using the same arithmetic.
 */
export interface PauseView {
  /**
   * Total wall-clock pause in ms. With `wallNow` passed to `view` and phase 'paused', this is
   * `GameState.pausedWallMs + max(0, wallNow − pauseStartedWall)`: the pause still running is
   * included and a negative delta (clock change) counts as 0. Otherwise (no `wallNow`, or not
   * paused) it is `GameState.pausedWallMs`, the total of pauses already ended.
   */
  readonly pausedWallMs: number;
  /** The 10-minute cap (§2.5). */
  readonly capMs: 600_000;
  /**
   * `pausedWallMs > capMs`, strictly: exactly 600 000 ms (10:00) is not over the cap, 600 001 is
   * (§2.5 "passes 10 min"). Always defined; without `wallNow` it reflects ended pauses only, so
   * it is false during a pause and can be true only once the game is abandoned.
   */
  readonly overCap: boolean;
}

/**
 * What the play screen reads (§8.2 Play, §6.9). A pure function of (state, now, wallNow?):
 * remaining times are computed from timestamps, never counted down.
 */
export interface GameView {
  readonly phase: Phase;
  readonly mode: Mode;
  /** Digits typed so far ("" when empty). */
  readonly entry: string;
  /** ✓ is disabled while the entry is empty (§2.1). */
  readonly canSubmit: boolean;
  /** The problem on screen (Answering and Feedback). */
  readonly problem: { readonly seq: number; readonly op: Op; readonly left: number; readonly right: number } | null;
  readonly feedback: {
    readonly outcome: Outcome;
    readonly points: Points;
    readonly correctAnswer: number;
    readonly givenAnswer: number | null;
    /** A tap continues after 0.5 s (§2.1). */
    readonly canContinue: boolean;
  } | null;
  /** Running score (A3) and counts. */
  readonly score: number;
  readonly right: number;
  readonly wrong: number;
  readonly skipped: number;
  readonly timedOut: number;
  /**
   * Versus only (§2.4); null in other modes. Before START the NPC is not set up yet
   * (`GameState.npc` is null), so this reads `{ score: 0, leader: 'tie' }`.
   */
  readonly npc: { readonly score: number; readonly leader: Leader } | null;
  /** 3-2-1 remaining (monotonic ms); null outside Countdown. */
  readonly countdownRemainingMs: number | null;
  /** Modes 1 and 3: game time left and total (D or 300 000); null in Mode 2. */
  readonly gameRemainingMs: number | null;
  readonly gameTotalMs: number | null;
  /** Mode 2: time left for the problem on screen and the limit L; null otherwise. */
  readonly problemRemainingMs: number | null;
  readonly problemTotalMs: number | null;
  /** Mode 2: "Problem k of 20" (§2.3); null otherwise. */
  readonly progress: { readonly current: number; readonly total: 20 } | null;
  /** Pause cap (§2.5). See `PauseView`. */
  readonly pause: PauseView;
  /** Set when the game is abandoned; 'pause_cap' shows "paused for a long time" (§8.2). */
  readonly abandonReason: EngineAbandonReason | null;
}

// ------------------------------------------------------------------------------- functions

/**
 * Injected collaborators for `step`. Optional: the defaults are the real implementations
 * (the lognormal NPC, §5.3). Tests pass `ScriptedNpcModel` from test/fakes.
 */
export interface EngineDeps {
  readonly npc: NpcModel;
}

/** `step` result (§2.7). */
export interface StepResult {
  readonly state: GameState;
  readonly effects: readonly Effect[];
}

/** §6.5 `createGame(config, ids, stats, now)` plus the resolved GameOptions. Phase 'ready'. */
export type CreateGame = (
  config: GameConfig,
  ids: GameIds,
  stats: FactStatsSnapshot,
  now: number,
  options: GameOptions,
) => GameState;

/**
 * §2.7 `step(state, ev)`: pure. Before handling any event it processes every deadline already
 * due, in time order (countdown end, feedback end, Mode 2 problem limit, game end, NPC events).
 */
export type Step = (state: GameState, ev: EngineEvent, deps?: EngineDeps) => StepResult;

/**
 * UI read model at monotonic `now`. `wallNow` (wall clock, `Date.now()`, as on PAUSE/RESUME/END)
 * is optional and only affects `pause` while the phase is 'paused': it adds the running pause
 * to `pause.pausedWallMs` so the pause screen can show the over-cap state before RESUME (§2.5,
 * CR1, contracts v2). Every other field is a function of (state, now) alone.
 */
export type View = (state: GameState, now: number, wallNow?: number) => GameView;

/** §2.6 configKey. */
export type ConfigKey = (c: GameConfig) => string;

/** Validates untrusted input (setup, card JSON, restore) into a GameConfig (§2.6, §7.5, A41). */
export type ValidateConfig = (input: unknown) => ConfigValidation;
