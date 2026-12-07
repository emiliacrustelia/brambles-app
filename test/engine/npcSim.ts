// A direct simulation of one Versus NPC over a 5-minute game (PLAN §5.2, §5.4), without the
// reducer: T_k = T_(k−1) + t_k, scored only while T_k ≤ 300 s. step.versus.test.ts proves the
// engine reaches the same totals from the same 'npc' stream, so Monte Carlo results transfer.
import type { NpcTotals } from '@/engine/game/types';
import type { NpcParams } from '@/engine/ports';
import { sampleNpcProblem } from '@/engine/npc/npc';
import { seedStream } from '@/engine/rng';

export const VERSUS_MS = 300_000;

export interface SimulatedGame extends NpcTotals {
  /** NPC problems scored (right + wrong + skipped). */
  readonly problems: number;
}

/** Plays the NPC of a Versus game with this game seed on its 'npc' stream, as the engine does. */
export function simulateNpcGame(params: NpcParams, gameSeed: number): SimulatedGame {
  let rng = seedStream(gameSeed, 'npc');
  let t = 0;
  let right = 0;
  let wrong = 0;
  let skipped = 0;
  for (;;) {
    const r = sampleNpcProblem(params, rng);
    rng = r.rng;
    t += r.sample.timeMs;
    if (t > VERSUS_MS) break;
    if (r.sample.outcome === 'right') right++;
    else if (r.sample.outcome === 'wrong') wrong++;
    else skipped++;
  }
  return { score: 3 * right - wrong, right, wrong, skipped, problems: right + wrong + skipped };
}
