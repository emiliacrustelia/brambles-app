// Monotonic clock for the engine and every play timer (PLAN §6.4, A33). `performance.now()` never
// jumps when the user changes the time; it may stop while the device sleeps, which is why pause
// time uses the wall clock instead (§2.5). Changes here need the `human-reviewed` label.
//
// E2E time scale (C8 v5, §14.3): only in a build with EXPO_PUBLIC_E2E=1 (the `e2e` EAS profile)
// the clock runs E2E_TIME_SCALE times faster from an anchor taken when the module loads. In
// every other build the scale is exactly 1. The engine never sees the flag.
import type { Clock } from './types';

export const E2E_TIME_SCALE = 10;

/** `raw` unchanged unless `e2e`, then `anchor + (raw − anchor) × scale`. Non-decreasing whenever `raw` is. */
export function createMonotonicClock(e2e: boolean, raw: () => number = () => performance.now()): Clock {
  if (!e2e) return { now: raw };
  const anchor = raw();
  return { now: () => anchor + (raw() - anchor) * E2E_TIME_SCALE };
}

export const monotonicClock: Clock = createMonotonicClock(process.env.EXPO_PUBLIC_E2E === '1');
