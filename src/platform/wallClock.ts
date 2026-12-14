// Wall clock (PLAN §2.5, §6.4): `Date.now()`, for pause deltas, `created_at` stamps and the gate
// cooldown. It can jump with a clock change; callers treat a negative delta as 0.
// Changes here need the `human-reviewed` label.
//
// Every build uses this same real-time clock, the e2e build included: there is no time scale
// (C8 v7, developer decision 2026-12-13).
import type { WallClock } from './types';

export const systemWallClock: WallClock = { now: () => Date.now() };
