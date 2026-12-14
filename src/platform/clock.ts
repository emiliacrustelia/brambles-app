// Monotonic clock for the engine and every play timer (PLAN §6.4, A33). `performance.now()` never
// jumps when the user changes the time; it may stop while the device sleeps, which is why pause
// time uses the wall clock instead (§2.5). Changes here need the `human-reviewed` label.
//
// Every build uses this same real-time clock, the e2e build included: there is no time scale
// (C8 v7, developer decision 2026-12-13).
import type { Clock } from './types';

export const monotonicClock: Clock = { now: () => performance.now() };
