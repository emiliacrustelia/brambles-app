// Wall clock (PLAN §2.5, §6.4): `Date.now()`, for pause deltas, `created_at` stamps and the gate
// cooldown. It can jump with a clock change; callers treat a negative delta as 0.
// Changes here need the `human-reviewed` label.
import type { WallClock } from './types';

export const systemWallClock: WallClock = { now: () => Date.now() };
