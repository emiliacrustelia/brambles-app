// Play-loop numbers from the plan (§2.1–§2.5, §2.7 deadline table, A4, A7). One place, pinned by
// rules.test.ts. Changing any of them is a plan change (and may need a RULES_VERSION bump).
import type { GameConfig } from './types';

/** 3-2-1 before the first problem and after every resume; outside game time (§2.1). */
export const COUNTDOWN_MS = 3000;
/** Feedback hold after a right answer (A4). Other outcomes use GameOptions.wrongAnswerHoldMs. */
export const RIGHT_HOLD_MS = 400;
/** A tap ends feedback early once it has shown this long (§2.1, A4). */
export const CONTINUE_AFTER_MS = 500;
/** Modes 1 and 3: with less game time than this left, the game ends instead of a new problem (§2.2). */
export const MIN_PROBLEM_MS = 500;
/** Mode 2 always has exactly 20 scored problems (§2.3). */
export const COUNTDOWN_PROBLEMS = 20;
/** Mode 3 lasts 5:00 of game time (§2.4). */
export const VERSUS_MS = 300_000;
/** Total wall-clock pause allowed per game; 10:00 is allowed, 10:00.001 abandons (§2.5, A7). */
export const PAUSE_CAP_MS = 600_000;
/** Entry holds at most 3 digits (§2.1). */
export const MAX_ENTRY_DIGITS = 3;

/** §2.5: a pause total is over the cap only when it passes 10:00 (600 000 ms is allowed). */
export function overPauseCap(pausedWallMs: number): boolean {
  return pausedWallMs > PAUSE_CAP_MS;
}

/** Game-time length of Modes 1 and 3 (D or 300 000 ms); null for Mode 2 (no overall clock). */
export function gameTotalMs(config: GameConfig): number | null {
  switch (config.mode) {
    case 'sprint':
      return config.durationSec * 1000;
    case 'versus':
      return VERSUS_MS;
    case 'countdown':
      return null;
  }
}

/** Mode 2 per-problem limit L in ms; null otherwise. */
export function problemLimitMs(config: GameConfig): number | null {
  return config.mode === 'countdown' ? config.perProblemSec * 1000 : null;
}
