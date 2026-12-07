// Scoring (PLAN §2.1, S11, A3, A23): points per outcome, score and accuracy.
import type { Outcome, Points } from './game/types';

/** §2.1: right +3, wrong −1, skipped and timed out 0. */
export const POINTS: Readonly<Record<Outcome, Points>> = {
  right: 3,
  wrong: -1,
  skipped: 0,
  timed_out: 0,
};

export function pointsFor(outcome: Outcome): Points {
  return POINTS[outcome];
}

/** Score = 3 × right − wrong; can be negative (§2.1). */
export function score(right: number, wrong: number): number {
  return 3 * right - wrong;
}

/** right / (right + wrong) in [0, 1], or null when right + wrong = 0 (shown as "—", §2.1). */
export function accuracy(right: number, wrong: number): number | null {
  const n = right + wrong;
  return n === 0 ? null : right / n;
}

/**
 * Accuracy as a whole percentage, or null for "—". Rounded to nearest, but never shown as 100
 * with a wrong answer or as 0 with a right one, so the rounding never misstates a perfect or an
 * all-wrong game.
 */
export function accuracyPct(right: number, wrong: number): number | null {
  const a = accuracy(right, wrong);
  if (a === null) return null;
  const pct = Math.round(a * 100);
  if (wrong > 0 && pct === 100) return 99;
  if (right > 0 && pct === 0) return 1;
  return pct;
}

/** "—" when right + wrong = 0, otherwise "N%" (§2.1). */
export function formatAccuracy(right: number, wrong: number): string {
  const pct = accuracyPct(right, wrong);
  return pct === null ? '—' : `${pct}%`;
}
