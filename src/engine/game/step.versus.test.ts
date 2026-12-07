// Mode 3, Versus with a scripted NPC (§2.4, §5.2, §5.4, §14.2 Versus, A11).
import * as fc from 'fast-check';

import { Driver } from '../../../test/engine/driver';
import { ScriptedNpcModel } from '../../../test/fakes/npc';
import type { NpcModel, NpcParams, NpcSample, RngState } from '../ports';
import { seedStream, uniform } from '../rng';
import type { GameConfig } from './types';

const T = 300_000;
const versus: GameConfig = { mode: 'versus', npc: { preset: 'medium' }, focus: 'off', ops: ['add'] };

/** Waits out the whole game without answering (Versus has no per-problem limit). */
function idleToEnd(d: Driver): void {
  let guard = 0;
  while (d.state.phase !== 'finished' && guard++ < 1000) d.advance(Math.max(0, (d.wakeAt as number) - d.now));
}

/**
 * A test NPC that, like the real one (§5.2), consumes exactly three uniforms from the 'npc'
 * stream per problem whatever the outcome. Records every (k, rng) it was asked for.
 */
class UniformNpc implements NpcModel {
  readonly calls: { k: number; rng: RngState }[] = [];
  calibrate(): NpcParams {
    return { avgMs: 4000, minMs: 1000, maxMs: 15000, mu: 0, sigma: 0, cdfMin: 0, cdfMax: 1, skip: 0.2, accuracy: 0.75 };
  }
  sample(params: NpcParams, k: number, rng: RngState): { sample: NpcSample; rng: RngState } {
    this.calls.push({ k, rng });
    const t = uniform(rng);
    const sk = uniform(t.state);
    const rt = uniform(sk.state);
    const outcome = sk.value < params.skip ? 'skipped' : rt.value < params.accuracy ? 'right' : 'wrong';
    return { sample: { timeMs: 1000 + Math.floor(t.value * 6000), outcome }, rng: rt.state };
  }
}

describe('Versus', () => {
  it('calibrates once at START and draws NPC problem 0 on the npc stream', () => {
    const model = new ScriptedNpcModel([{ timeMs: 4000, outcome: 'right' }]);
    const d = new Driver(versus, { npc: model, seed: 77 }).start();
    expect(model.calibrated).toEqual([{ preset: 'medium' }]);
    expect(model.sampled).toEqual([0]);
    expect(d.state.npc).toMatchObject({ nextAt: 4000, k: 1, score: 0, nextOutcome: 'right', rng: seedStream(77, 'npc') });
    expect(d.view.npc).toEqual({ score: 0, leader: 'tie' });
  });

  it('applies NPC events in order up to 300 s, including one at exactly 300 s', () => {
    const d = new Driver(versus, { npc: [{ timeMs: 4000, outcome: 'right' }] }).start();
    idleToEnd(d);
    expect(d.state.npc?.right).toBe(75);
    expect(d.summary).toEqual({
      score: 0,
      gameMs: T,
      pausedMs: 0,
      npc: { score: 225, right: 75, wrong: 0, skipped: 0 },
      versusResult: 'loss',
    });
  });

  it('drops an NPC problem that would finish after 300 s', () => {
    const d = new Driver(versus, { npc: [{ timeMs: 7000, outcome: 'right' }] }).start();
    idleToEnd(d);
    expect(d.summary?.npc).toEqual({ score: 126, right: 42, wrong: 0, skipped: 0 }); // 43 × 7 s = 301 s
  });

  it('applies outcomes in script order with the right points', () => {
    const d = new Driver(versus, {
      npc: [
        { timeMs: 1000, outcome: 'right' },
        { timeMs: 1000, outcome: 'wrong' },
        { timeMs: 1000, outcome: 'skipped' },
        { timeMs: 1000, outcome: 'wrong' },
        { timeMs: 200_000, outcome: 'right' },
      ],
    })
      .start()
      .untilAnswering();
    const scores: number[] = [];
    for (let i = 0; i < 4; i++) {
      d.advance(1000);
      scores.push(d.view.npc!.score);
    }
    expect(scores).toEqual([3, 2, 2, 1]);
    expect(d.state.npc).toMatchObject({ right: 1, wrong: 2, skipped: 1 });
  });

  it('the NPC rests during feedback and pause, and emits wake-ups for its events', () => {
    const d = new Driver(versus, { npc: [{ timeMs: 4000, outcome: 'right' }], holdMs: 1200 }).start().untilAnswering();
    // Idle child: the wake-up is the NPC's event at game 4000 = monotonic 7000.
    expect(d.wakeAt).toBe(7000);
    d.answer(false, 2000); // game 2000; feedback 1200 ms
    expect(d.wakeAt).toBe(5000 + 1200);
    d.advance(1200); // next problem at 6200, game time 2000
    expect(d.wakeAt).toBe(6200 + 2000);
    d.advance(1000); // game 3000
    d.pause();
    expect(d.wakeAt).toBeNull();
    d.advance(60_000);
    expect(d.view.npc?.score).toBe(0);
    d.resume().untilAnswering(); // 3-2-1, new problem at game 3000
    d.advance(999);
    expect(d.view.npc?.score).toBe(0);
    d.advance(1);
    expect(d.view.npc?.score).toBe(3);
    expect(d.state.npc?.nextAt).toBe(8000);
  });

  it('result: win, loss and tie on equal scores; the leader tracks the live score', () => {
    const win = new Driver(versus, { npc: [{ timeMs: 1000, outcome: 'skipped' }] }).start().untilAnswering();
    win.answer(true, 500);
    expect(win.view.npc?.leader).toBe('you');
    idleToEnd(win);
    expect(win.summary?.versusResult).toBe('win');

    const loss = new Driver(versus, { npc: [{ timeMs: 1000, outcome: 'right' }] }).start().untilAnswering();
    loss.advance(1000);
    expect(loss.view.npc?.leader).toBe('npc');
    idleToEnd(loss);
    expect(loss.summary?.versusResult).toBe('loss');

    const tie = new Driver(versus, {
      npc: [
        { timeMs: 1000, outcome: 'wrong' },
        { timeMs: 1000, outcome: 'skipped' },
      ],
    })
      .start()
      .untilAnswering();
    tie.answer(false, 2000);
    idleToEnd(tie);
    expect(tie.summary?.score).toBe(-1);
    expect(tie.summary?.npc?.score).toBe(-1);
    expect(tie.summary?.versusResult).toBe('tie');
    expect(tie.view.npc?.leader).toBe('tie');
  });

  it('an abandoned Versus writes no summary', () => {
    const d = new Driver(versus).start().untilAnswering().end();
    expect(d.summary).toBeUndefined();
  });

  it('child input never changes the NPC stream (A11, fast-check)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2 ** 32 - 1 }),
        fc.array(fc.record({ think: fc.integer({ min: 300, max: 9000 }), act: fc.constantFrom('right', 'wrong', 'skip') }), { maxLength: 25 }),
        (seed, plays) => {
          const idle = new UniformNpc();
          const a = new Driver(versus, { npc: idle, seed }).start();
          idleToEnd(a);
          const busy = new UniformNpc();
          const b = new Driver(versus, { npc: busy, seed }).start().untilAnswering();
          for (const p of plays) {
            if (b.state.phase !== 'answering' || (b.view.gameRemainingMs as number) <= p.think + 500) break;
            if (p.act === 'skip') b.skip(p.think);
            else b.answer(p.act === 'right', p.think);
            b.untilAnswering();
          }
          idleToEnd(b);
          // The same game time was played (300 s), so the NPC drew the same problems from the
          // same stream states and reached the same totals.
          expect(b.summary?.gameMs).toBe(T);
          expect(busy.calls).toEqual(idle.calls);
          expect(b.summary?.npc).toEqual(a.summary?.npc);
          expect(b.state.npc?.rng).toEqual(a.state.npc?.rng);
        },
      ),
      { numRuns: 30 },
    );
  });
});
