// Display timing (PLAN §6.9 "Timer" and "Display timers", A31, A33). Pure helpers that let the
// play screen set one timeout for the next visible change instead of any interval. They read
// remaining times from `view()` and never touch engine state, so a late timeout just shows the
// current value.
//
// Readouts round remaining time up: a 3:00 Sprint shows 3:00 until a second has passed and 0:00
// only when time is up. The m:ss readout, the pebbles and the 3-2-1 change on whole-second
// boundaries of remaining time; the stepped Sprint/Versus timer changes on a finer grid.
import type { GameView } from './types';

/** Stepped timer rate for Sprint and Versus (A31: 4–10 a second, default 5). The one constant. */
export const TIMER_STEPS_PER_SECOND = 5;
/** 200 ms: one step. Divides 1000, so every second boundary is also a step boundary. */
export const TIMER_STEP_MS = 1000 / TIMER_STEPS_PER_SECOND;

/**
 * Delay from `remainingMs` to the next multiple of `periodMs` below it, in (0, periodMs] for
 * any positive remaining time; null when time is up. Clamped to at least 1 ms, which only
 * matters for fractional remaining times under 1 ms, so a caller never spins on a 0 ms timeout.
 */
export function delayToBoundary(remainingMs: number, periodMs: number): number | null {
  if (!(remainingMs > 0)) return null;
  const below = (Math.ceil(remainingMs / periodMs) - 1) * periodMs;
  return Math.max(1, remainingMs - below);
}

/** A33: delay to the next second boundary (m:ss readout, pebbles, 3-2-1). 1–1000 ms, or null. */
export function nextSecondDelay(remainingMs: number): number | null {
  return delayToBoundary(remainingMs, 1000);
}

/** A31: delay to the next stepped-timer boundary. 1–200 ms, or null. */
export function nextStepDelay(remainingMs: number): number | null {
  return delayToBoundary(remainingMs, TIMER_STEP_MS);
}

/** Whole seconds shown for a remaining time (rounded up; 0 when time is up). */
export function displaySeconds(remainingMs: number): number {
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

/** The m:ss readout (§2.2), e.g. 180 000 → "3:00", 59 001 → "1:00", 59 000 → "0:59". */
export function formatClock(remainingMs: number): string {
  const total = displaySeconds(remainingMs);
  const m = Math.floor(total / 60);
  const ss = String(total % 60).padStart(2, '0');
  return `${m}:${ss}`;
}

/** Pebbles left: one stone per remaining second (§2.3, §6.9). */
export const stonesLeft = displaySeconds;

/**
 * The stepped timer's progress (A31): remaining time rounded up to the step grid, over the total.
 * 1 at the start, 0 only when time is up, and it never rises as time passes.
 */
export function steppedFraction(remainingMs: number, totalMs: number): number {
  if (!(totalMs > 0) || !(remainingMs > 0)) return 0;
  const stepped = Math.ceil(remainingMs / TIMER_STEP_MS) * TIMER_STEP_MS;
  return Math.min(1, stepped / totalMs);
}

/**
 * When the play screen should next re-read the view (one timeout, A33), or null when nothing on
 * screen changes with time: the 3-2-1 numbers each second; in Sprint and Versus the stepped
 * timer (its grid includes the readout's second boundaries); in Countdown the pebbles each second
 * (the bar and ring there run continuously through withTiming, §6.9).
 */
export function nextDisplayChangeMs(v: GameView): number | null {
  if (v.phase === 'countdown') return nextSecondDelay(v.countdownRemainingMs as number);
  if (v.phase !== 'answering') return null;
  if (v.gameRemainingMs !== null) return nextStepDelay(v.gameRemainingMs);
  return nextSecondDelay(v.problemRemainingMs as number);
}
