// Mode 2, Countdown (§2.3, §2.7, §14.2 Countdown, A5).
import * as fc from 'fast-check';

import { Driver } from '../../../test/engine/driver';
import type { GameConfig } from './types';

const cfg = (perProblemSec: number): GameConfig => ({ mode: 'countdown', perProblemSec, focus: 'off', ops: ['sub', 'div'] });

describe('Countdown', () => {
  it('plays exactly 20 scored problems, then finishes after the 20th feedback', () => {
    const d = new Driver(cfg(5), { holdMs: 1200 }).start().untilAnswering();
    for (let i = 1; i <= 20; i++) {
      expect(d.state.phase).toBe('answering');
      expect(d.view.progress).toEqual({ current: i, total: 20 });
      if (i % 4 === 0) d.skip(1000);
      else d.answer(i % 3 !== 0, 1000);
      if (i < 20) d.untilAnswering();
    }
    expect(d.state.phase).toBe('feedback');
    expect(d.state.nextPick).toBeNull();
    d.advance(1200);
    expect(d.state.phase).toBe('finished');
    expect(d.attempts.map((a) => a.seq)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(d.summary).toEqual({ score: d.state.score, gameMs: 20_000, pausedMs: 0, npc: null, versusResult: null });
    expect(d.view.gameRemainingMs).toBeNull();
    // A 20-problem Countdown never repeats a fact (§3.2 step 5).
    const ids = d.attempts.map((a) => `${a.op}:${a.factRow}:${a.factCol}`);
    expect(new Set(ids).size).toBe(20);
  });

  it('a timeout at L gives timed_out, 0 points, discards the partial entry and reveals the answer', () => {
    const d = new Driver(cfg(5), { holdMs: 1300 }).start().untilAnswering();
    const p = d.state.problem!;
    d.advance(1000).type(9);
    d.advance(3999);
    expect(d.state.phase).toBe('answering');
    expect(d.view.problemRemainingMs).toBe(1);
    d.advance(1);
    expect(d.state.phase).toBe('feedback');
    expect(d.attempts[0]).toMatchObject({
      outcome: 'timed_out',
      points: 0,
      givenAnswer: null,
      responseMs: 5000,
      firstKeyMs: 1000,
      keyPresses: 1,
      correctAnswer: p.fact.answer,
    });
    expect(d.effects.filter((e) => e.type === 'feedback').map((e) => (e.type === 'feedback' ? e.kind : null))).toEqual(['timed_out']);
    expect(d.state.entry).toBe('');
    expect(d.state.timedOut).toBe(1);
    expect(d.view.feedback).toMatchObject({ outcome: 'timed_out', points: 0, correctAnswer: p.fact.answer, givenAnswer: null });
    expect(d.state.feedback?.endsAtNow).toBe(8000 + 1300);
  });

  it('the timer restarts for every problem and rests during feedback', () => {
    const d = new Driver(cfg(4)).start().untilAnswering();
    d.answer(true, 3000);
    expect(d.view.problemRemainingMs).toBe(1000); // frozen where the answer stopped it
    d.advance(399);
    expect(d.view.problemRemainingMs).toBe(1000);
    d.advance(1);
    expect(d.view.problemRemainingMs).toBe(4000);
    expect(d.view.problemTotalMs).toBe(4000);
    d.advance(4000);
    expect(d.attempts[1].outcome).toBe('timed_out');
    expect(d.attempts[1].responseMs).toBe(4000);
  });

  it('a late WAKE times out at L, not when the wake fires; a ✓ after L is ignored', () => {
    const d = new Driver(cfg(3)).start().untilAnswering();
    d.type(d.state.problem!.fact.answer);
    d.sleep(3200);
    d.send({ type: 'SUBMIT' });
    expect(d.attempts).toHaveLength(1);
    expect(d.attempts[0].outcome).toBe('timed_out');
    expect(d.attempts[0].responseMs).toBe(3000);
    expect(d.state.feedback?.startedAtNow).toBe(6000);
  });

  it('scheduleWake reports the problem limit while answering', () => {
    const d = new Driver(cfg(7)).start().untilAnswering();
    expect(d.send({ type: 'DIGIT', digit: 1 })).toEqual([{ type: 'scheduleWake', atNow: 3000 + 7000 }]);
  });

  it('an idle child times out every problem: 20 timed_out, score 0, for any L (fast-check)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 20 }), fc.integer({ min: 1200, max: 1500 }), (L, hold) => {
        const d = new Driver(cfg(L), { holdMs: hold }).start();
        let guard = 0;
        while (d.state.phase !== 'finished' && guard++ < 200) d.advance(Math.max(0, (d.wakeAt as number) - d.now));
        expect(d.state.phase).toBe('finished');
        expect(d.attempts).toHaveLength(20);
        expect(d.attempts.every((a) => a.outcome === 'timed_out' && a.responseMs === L * 1000)).toBe(true);
        expect(d.summary?.score).toBe(0);
        expect(d.summary?.gameMs).toBe(20 * L * 1000);
        expect(d.now).toBe(3000 + 20 * (L * 1000 + hold));
      }),
      { numRuns: 30 },
    );
  });
});
