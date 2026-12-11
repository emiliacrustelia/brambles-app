// CI budget (PLAN §4.8 "Budget"): 10,000 picks over the full 663-fact pool in under 2 s. The
// selector state carries a realistic history (the snapshot of a simulated child after 20 days),
// and every pick is followed by its record, as in play.
import { runLearnerSnapshot } from '../../../test/engine/learnerSim';
import type { GameConfig } from '../game/types';
import { seedStream } from '../rng';
import { adaptiveSelector, type AdaptiveState } from './selector';

const CONFIG: GameConfig = { mode: 'sprint', durationSec: 600, focus: 'gentle', ops: ['add', 'sub', 'mul', 'div'] };

describe('selector budget (§4.8)', () => {
  it('10,000 picks over 663 facts take under 2 s', () => {
    const snapshot = runLearnerSnapshot('typical', 'gentle', 3, 20);
    const t0 = performance.now();
    const init = adaptiveSelector.init({ config: CONFIG, stats: snapshot, rng: seedStream(11, 'child') });
    let s: AdaptiveState = init.state;
    let r = init.rng;
    for (let k = 0; k < 10_000; k++) {
      const p = adaptiveSelector.pick(s, { seq: k + 1, afterCountdown: k === 0 }, r);
      r = p.rng;
      s = adaptiveSelector.record(p.state, p.pick.fact, {
        outcome: k % 7 === 0 ? 'wrong' : 'right',
        responseMs: 1500 + (k % 13) * 100,
        firstKeyMs: 900,
        keyPresses: 2,
        afterCountdown: k === 0,
      });
    }
    const ms = performance.now() - t0;
    if (process.env.BENCH_LOG) process.stdout.write(`10,000 picks: ${ms.toFixed(0)} ms\n`);
    expect(s.stats).toHaveLength(663);
    expect(ms).toBeLessThan(2000);
  });
});
