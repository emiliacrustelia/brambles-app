// Wall clock (PLAN §2.5, §6.4): `Date.now()`, for pause deltas, `created_at` stamps and the gate
// cooldown. It can jump with a clock change; callers treat a negative delta as 0.
// Changes here need the `human-reviewed` label.
//
// E2E time scale (C8 v5, §14.3): only in a build with EXPO_PUBLIC_E2E=1 (the `e2e` EAS profile)
// it runs 10 times faster from an anchor taken when the module loads, so the pause cap keeps its
// ratio to game time (the monotonic clock uses the same scale). Everywhere else the scale is 1.
import type { WallClock } from './types';

export const E2E_WALL_SCALE = 10;

/** `raw` unchanged unless `e2e`, then `anchor + (raw − anchor) × scale`. */
export function createWallClock(e2e: boolean, raw: () => number = () => Date.now()): WallClock {
  if (!e2e) return { now: raw };
  const anchor = raw();
  return { now: () => anchor + (raw() - anchor) * E2E_WALL_SCALE };
}

export const systemWallClock: WallClock = createWallClock(process.env.EXPO_PUBLIC_E2E === '1');
