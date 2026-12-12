// Once-a-minute time announcements for Sprint and Versus (PLAN §10.1). Pure: the play clock's
// existing display timeout calls this on each tick, so there is no extra timer (A33).
import { displaySeconds } from '@/engine/game/display';

/**
 * The whole minutes left to announce when the display moves from `previousMs` to `remainingMs`
 * of game time, or null. Only exact minute marks above zero count ("4 minutes left", "1 minute
 * left"); the start and the end are never announced. A late tick that skipped a mark still
 * announces the mark it crossed, once.
 */
export function minuteCrossed(previousMs: number, remainingMs: number): number | null {
  const before = displaySeconds(previousMs);
  const after = displaySeconds(remainingMs);
  if (after >= before) return null;
  // The largest whole minute m with after <= 60 m < before.
  const m = Math.floor((before - 1) / 60);
  return m >= 1 && after <= m * 60 ? m : null;
}
