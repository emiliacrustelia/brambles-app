// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
//
// C6: store APIs and the session effect runner (PLAN §6.5, §6.6, §6.11, A15, A39). Type-only.
// Implemented in src/state/ (appStore.ts in step 03d, sessionStore.ts and effects.ts in step
// 04). Persistent data is not mirrored here: screens read it through the repositories (§6.5).
// Changes here need the `human-reviewed` label.
import type { GateFailures, Repos } from '@/db/types';
import type { Effect, EngineEvent, GameConfig, GameIds, GameOptions, GameState } from '@/engine/game/types';
import type { FactStatsSnapshot } from '@/engine/selector';
import type { Clock, HapticsAdapter, SoundAdapter, WallClock } from '@/platform/types';
import type { SensoryFeedback } from '@/theme/themes';

// ------------------------------------------------------------------------------- app store

/** The gate unlock lasts while the parent is active: 5 min idle locks it (A15, §6.6). */
export type GateIdleMs = 300_000;

/**
 * After an external sheet settles while the app is not yet 'active', the app must be back within
 * this many wall-clock ms or the gate locks on return (developer decision 2026-12-13, A15, §6.6).
 * Android delivers the sheet's result in onActivityResult just before onResume, so the JS side sees
 * the call settle while AppState still says 'background'; the 'active' event follows within ms.
 */
export type ExternalSheetReturnGraceMs = 2_000;

/** Actions that need the fresh six-digit step-up challenge even when unlocked (A39, §8.2). */
export type StepUpAction = 'delete_all' | 'restore' | 'delete_profile' | 'reset' | 'export';

/** One-time notices shown on the next suitable screen (§8.2 Child home). */
export interface Notice {
  readonly id: number;
  /** An abandoned game (user, pause cap or killed) for this profile. */
  readonly kind: 'game_abandoned';
  readonly profileId: number;
}

/** Cooldown state, read from `gate_failures` and `gate_locked_until` (A39). */
export interface GateCooldown {
  readonly failures: GateFailures;
  /** Wall-clock epoch ms; null when no cooldown is running. */
  readonly lockedUntil: number | null;
}

/**
 * App-wide session state (§6.5, §6.6). Times are wall-clock epoch ms from the injected
 * WallClock. `gateUnlockedUntil` is in memory only and never persisted or restored (§7.5).
 */
export interface AppStore {
  readonly activeProfileId: number | null;
  /** §6.6 `appStore.gateUnlockedUntil`; null when locked. Extended by `touch` (idle tracking). */
  readonly gateUnlockedUntil: number | null;
  /** Last parent-area interaction, for the 5-minute idle lock. */
  readonly lastInteractionAt: number | null;
  readonly cooldown: GateCooldown;
  /** The one action a step-up challenge allowed; consumed by that action. */
  readonly stepUp: StepUpAction | null;
  readonly notices: readonly Notice[];

  setActiveProfile(profileId: number | null): void;
  /** Correct gate answer: unlock for 5 min idle, clear failures and cooldown (persisted). */
  unlockGate(): Promise<void>;
  /**
   * Lock: leaving parent/*, AppState background, idle expiry, or the Lock button (A15). A background
   * caused by the app's own share sheet or document picker does not lock (see `withExternalSheet`).
   */
  lock(): void;
  /** Parent-area interaction: extends the unlock by the idle window. */
  touch(): void;
  /** True while unlocked at the current wall-clock time. */
  isUnlocked(): boolean;
  /** Reads the persisted cooldown from settings (startup, gate mount). */
  loadCooldown(): Promise<void>;
  /** Wrong gate answer: count it; the 3rd miss starts the 30 s / 2 min / 10 min cooldown (persisted). */
  recordGateFailure(): Promise<void>;
  /** Remaining cooldown ms at the current wall-clock time (0 when none). */
  cooldownRemainingMs(): number;
  grantStepUp(action: StepUpAction): void;
  /** True once if `action` was granted; clears the grant. */
  consumeStepUp(action: StepUpAction): boolean;
  pushNotice(notice: Omit<Notice, 'id'>): void;
  dismissNotice(id: number): void;

  /**
   * C6 v2 (developer decision 2026-12-13, A15, §6.6): app-opened share sheets and document pickers
   * in flight (a counter, so overlapping calls nest). Read by the AppState gate binding.
   */
  readonly externalSheets: number;
  /**
   * Runs `run` (a call that shows the OS share sheet or document picker) as an external-sheet
   * window and returns its result or rejection unchanged. The window ends when `run` settles,
   * throws included. Where these sheets send the app to 'background' (Android: separate
   * activities), a background inside the window does not lock the gate; when the last window
   * ends, the gate locks unless the app is 'active' or becomes 'active' within
   * `ExternalSheetReturnGraceMs`. The 5-minute idle limit is not extended: time in the sheet
   * counts as idle. Background outside a window locks at once, as before. The services wrap
   * `share.shareFile` and `documentPicker.pickJson` with it; features do not call it.
   */
  withExternalSheet<T>(run: () => Promise<T>): Promise<T>;
}

export interface AppStoreDeps {
  readonly wallClock: WallClock;
  readonly settings: Repos['settings'];
}

// ------------------------------------------------------------------------------- session store

/** Per-game sensory settings: the resolved theme's feedback and the profile's switches (§6.10). */
export interface SessionSensory {
  readonly feedback: SensoryFeedback;
  readonly soundOn: boolean;
  readonly hapticsOn: boolean;
}

/** `begin` ids: the engine's GameIds plus what the effect runner needs to write rows. */
export interface SessionStart extends GameIds {
  readonly profileId: number;
  readonly sensory: SessionSensory;
}

/**
 * The live game (§6.5): one engine state, one reducer, `send(event)`. Components subscribe
 * with selectors over `view(state, now)`.
 */
export interface SessionStore {
  readonly state: GameState | null;
  readonly start: SessionStart | null;
  /** §6.5 begin: `createGame(config, ids, stats, clock.now(), options)`. */
  begin(config: GameConfig, start: SessionStart, stats: FactStatsSnapshot, options: GameOptions): void;
  /** Runs `step`, stores the new state, then runs each effect in order. No-op without a game. */
  send(event: EngineEvent): void;
  /** Clears the game and cancels the wake-up timer (results, leaving play). */
  end(): void;
  /** Resolves when every write this session enqueued has settled (before opening results). */
  settled(): Promise<void>;
}

/** What one effect runs against. */
export interface EffectContext {
  readonly start: SessionStart;
  readonly state: GameState;
}

/**
 * The effect runner (§6.5, §2.7): persistAttempt → write queue; finishGame → games.complete;
 * abandonGame → games.abandon; feedback → haptics and sound per theme and profile (A34: correct
 * and time-up only); scheduleWake → the single wake-up timer. It never throws: failures are
 * recorded as typed codes (§6.13) and never block play.
 */
export type RunEffect = (effect: Effect, ctx: EffectContext) => void;

export interface EffectRunnerDeps {
  readonly repos: Pick<Repos, 'attempts' | 'games'>;
  readonly haptics: HapticsAdapter;
  readonly sound: SoundAdapter;
  readonly clock: Clock;
  /** One wake-up timer: replaces any earlier one and sends WAKE at `atNow` (§6.5). */
  readonly scheduleWake: (atNow: number) => void;
}

export type CreateEffectRunner = (deps: EffectRunnerDeps) => RunEffect;
