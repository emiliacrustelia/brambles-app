// Pause, resume and the pause cap (§2.5, §2.7, §6.11, §14.2 Pause, A6, A7). The startup sweep
// (in_progress → abandoned/killed) is persistence work (03b), not the engine's.
import * as fc from 'fast-check';

import { Driver } from '../../../test/engine/driver';
import { remainingOf, type BagState } from '../bag';
import { factId } from '../facts';
import type { GameConfig } from './types';

const sprint: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['div'] };
const countdown: GameConfig = { mode: 'countdown', perProblemSec: 5, focus: 'off', ops: ['div'] };

const bag = (d: Driver) => d.state.selector.state as BagState;

describe('pause (§2.5, A6)', () => {
  it('voids the problem on screen: not persisted, its fact back in the bag, game time frozen', () => {
    const d = new Driver(sprint).start().untilAnswering();
    d.answer(true, 1000).untilAnswering();
    const p = d.state.problem!;
    d.advance(2000).type(5);
    d.pause();
    expect(d.state.phase).toBe('paused');
    expect(d.state.pausedFrom).toBe('answering');
    expect(d.state.problem).toBeNull();
    expect(d.state.entry).toBe('');
    expect(d.state.gameMsBefore).toBe(3000);
    expect(d.attempts).toHaveLength(1);
    expect(remainingOf(bag(d))).toContain(factId(p.fact));
    expect(remainingOf(bag(d))).toHaveLength(156 - 1);
    expect(d.effects.filter((e) => e.type === 'persistAttempt')).toHaveLength(1);
    d.advance(30_000);
    expect(d.view.gameRemainingMs).toBe(180_000 - 3000);
    expect(d.view.problem).toBeNull();
  });

  it('resume goes through the 3-2-1, then shows a new problem flagged afterCountdown', () => {
    const d = new Driver(sprint).start().untilAnswering();
    d.advance(1000).pause().advance(5000);
    const fx = d.send({ type: 'RESUME' });
    expect(d.state.phase).toBe('countdown');
    expect(fx).toEqual([{ type: 'scheduleWake', atNow: d.now + 3000 }]);
    d.advance(3000);
    expect(d.state.phase).toBe('answering');
    expect(d.state.problem?.afterCountdown).toBe(true);
    expect(d.state.problem?.seq).toBe(1); // a voided problem does not use up a seq
    expect(d.state.problem?.shownAtGameMs).toBe(1000);
    expect(d.state.pausedWallMs).toBe(5000);
  });

  it('pausing in feedback returns the already-picked next fact; pausing in the countdown voids nothing', () => {
    const d = new Driver(sprint).start().untilAnswering();
    d.answer(true, 1000);
    const next = d.state.nextPick!.fact;
    const left = remainingOf(bag(d)).length;
    d.advance(100).pause();
    expect(d.state.pausedFrom).toBe('feedback');
    expect(d.state.nextPick).toBeNull();
    expect(d.state.feedback).toBeNull();
    expect(remainingOf(bag(d))).toContain(next);
    expect(remainingOf(bag(d))).toHaveLength(left + 1);
    d.resume();
    const before = remainingOf(bag(d));
    d.advance(1000).pause();
    expect(d.state.pausedFrom).toBe('countdown');
    expect(remainingOf(bag(d))).toEqual(before);
    d.resume().untilAnswering();
    expect(d.state.problem?.seq).toBe(2);
  });

  it('a double PAUSE is a no-op', () => {
    const d = new Driver(sprint).start().untilAnswering().pause();
    const s = d.state;
    d.advance(1000);
    expect(d.send({ type: 'PAUSE' })).toEqual([]);
    expect(d.state).toBe(s);
  });

  it('a total pause of exactly 10:00 is allowed; 10:00.001 abandons with pause_cap', () => {
    const allowed = new Driver(sprint).start().untilAnswering().pause();
    allowed.advance(600_000).resume();
    expect(allowed.state.phase).toBe('countdown');
    expect(allowed.state.pausedWallMs).toBe(600_000);

    const over = new Driver(sprint).start().untilAnswering().pause();
    over.wall.advance(600_000.001);
    const fx = over.send({ type: 'RESUME' });
    expect(over.state.phase).toBe('abandoned');
    expect(over.state.abandonReason).toBe('pause_cap');
    expect(fx).toEqual([{ type: 'abandonGame', reason: 'pause_cap' }]);
    expect(over.view.abandonReason).toBe('pause_cap');
  });

  it('the cap sums every pause of the game', () => {
    const d = new Driver(sprint).start().untilAnswering();
    for (let i = 0; i < 3; i++) {
      d.pause().advance(200_000).resume().untilAnswering();
      d.advance(1000);
    }
    expect(d.state.pausedWallMs).toBe(600_000);
    d.pause();
    d.wall.advance(1);
    d.resume();
    expect(d.state.phase).toBe('abandoned');
    expect(d.state.abandonReason).toBe('pause_cap');
  });

  it('a negative wall delta (clock change) counts as 0', () => {
    const d = new Driver(sprint).start().untilAnswering().pause();
    d.wall.advance(-3_600_000);
    d.resume();
    expect(d.state.phase).toBe('countdown');
    expect(d.state.pausedWallMs).toBe(0);
  });

  it('pause time uses the wall clock, not the monotonic clock (the device may sleep)', () => {
    const d = new Driver(sprint).start().untilAnswering().pause();
    d.wall.advance(700_000); // the monotonic clock stood still while the device slept
    d.resume();
    expect(d.state.phase).toBe('abandoned');
  });

  it('END while paused abandons with reason user and counts the pause so far', () => {
    const d = new Driver(sprint).start().untilAnswering().pause().advance(4000).end();
    expect(d.state.phase).toBe('abandoned');
    expect(d.state.abandonReason).toBe('user');
    expect(d.state.pausedWallMs).toBe(4000);
  });

  it('pausedMs in the summary is the wall-clock pause total', () => {
    const d = new Driver({ ...countdown, perProblemSec: 2 }).start().untilAnswering();
    d.pause().advance(12_345).resume();
    for (let i = 0; i < 20; i++) d.untilAnswering().skip(100);
    d.advance(1200);
    expect(d.state.phase).toBe('finished');
    expect(d.summary?.pausedMs).toBe(12_345);
  });

  it('a pause after a due deadline applies the deadline first (a late PAUSE never rescues a timeout)', () => {
    const d = new Driver(countdown).start().untilAnswering();
    d.sleep(5000);
    d.pause();
    expect(d.attempts).toHaveLength(1);
    expect(d.attempts[0].outcome).toBe('timed_out');
    expect(d.state.pausedFrom).toBe('feedback');
  });

  it('Countdown: pausing in the 20th feedback, then resuming, finishes after the 3-2-1', () => {
    const d = new Driver(countdown).start().untilAnswering();
    for (let i = 0; i < 20; i++) {
      d.skip(200);
      if (i < 19) d.untilAnswering();
    }
    d.pause().advance(1000).resume();
    expect(d.state.phase).toBe('countdown');
    d.advance(3000);
    expect(d.state.phase).toBe('finished');
    expect(d.attempts).toHaveLength(20);
  });

  it('Sprint: with under 0.5 s left after a resume countdown, the game ends instead of a problem', () => {
    const d = new Driver(sprint).start().untilAnswering();
    d.advance(180_000 - 300).pause().resume().advance(3000);
    expect(d.state.phase).toBe('finished');
    expect(d.summary?.gameMs).toBe(180_000 - 300);
  });

  it('any pause/resume pattern keeps every bag cycle a permutation and never persists a voided problem (fast-check)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 32 - 1 }), fc.array(fc.constantFrom('answer', 'pauseA', 'pauseF'), { minLength: 1, maxLength: 60 }), (seed, acts) => {
        const d = new Driver(countdown, { seed }).start().untilAnswering();
        for (const a of acts) {
          if (d.state.phase !== 'answering') break;
          if (a === 'pauseA') {
            d.advance(100).pause().advance(100).resume().untilAnswering();
          } else {
            d.skip(100);
            if (a === 'pauseF') d.advance(100).pause().advance(100).resume();
            d.untilAnswering();
          }
        }
        const persisted = d.attempts.map((x) => `${x.op}:${x.factRow}:${x.factCol}`);
        // Countdown: at most 20 attempts, never a repeated fact within the 156-fact cycle.
        expect(new Set(persisted).size).toBe(persisted.length);
        expect(d.attempts.map((x) => x.seq)).toEqual(persisted.map((_, i) => i + 1));
      }),
      { numRuns: 60 },
    );
  });
});
