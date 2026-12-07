// Mode 1, Sprint (§2.2, §2.7, §14.2 Sprint, A4, A8, S14).
import { Driver, runScript } from '../../../test/engine/driver';
import { step } from './step';
import type { GameConfig } from './types';

const D = 180_000;
const sprint: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add', 'mul'] };

describe('Sprint', () => {
  it('ends at exactly D of game time; the problem on screen is dropped and not persisted', () => {
    const d = new Driver(sprint).start().untilAnswering();
    let answered = 0;
    // Answer every 2.5 s until less than 3 s of game time is left.
    while (D - d.state.gameMsBefore > 3000) {
      d.answer(answered % 3 !== 0, 2500);
      answered++;
      d.untilAnswering();
    }
    const left = D - d.state.gameMsBefore;
    const shownAt = d.now;
    d.type(1);
    d.advance(left - 1);
    expect(d.state.phase).toBe('answering');
    d.advance(1);
    expect(d.state.phase).toBe('finished');
    expect(d.now).toBe(shownAt + left);
    expect(d.attempts.length).toBe(answered);
    expect(d.summary).toEqual({
      score: d.state.score,
      gameMs: D,
      pausedMs: 0,
      npc: null,
      versusResult: null,
    });
    expect(d.state.problem).toBeNull();
    expect(d.state.gameMsBefore).toBe(D);
    // Score equals the persisted points (A23).
    expect(d.attempts.reduce((n, a) => n + a.points, 0)).toBe(d.state.score);
    expect(d.view.gameRemainingMs).toBe(0);
  });

  it('the clock rests during feedback', () => {
    const d = new Driver(sprint, { holdMs: 1400 }).start().untilAnswering();
    d.answer(false, 10_000);
    expect(d.view.gameRemainingMs).toBe(D - 10_000);
    d.advance(1399);
    expect(d.view.gameRemainingMs).toBe(D - 10_000);
    d.advance(1);
    expect(d.state.phase).toBe('answering');
    d.advance(5000);
    expect(d.view.gameRemainingMs).toBe(D - 15_000);
  });

  it('a 3-minute Sprint takes D of game time plus countdown and feedback of wall time', () => {
    const d = new Driver(sprint, { holdMs: 1200 }).start().untilAnswering();
    let feedbackMs = 0;
    while (d.state.phase === 'answering') {
      if ((d.view.gameRemainingMs as number) <= 2000) {
        d.advance(d.view.gameRemainingMs as number);
        break;
      }
      d.answer(true, 2000);
      feedbackMs += 400;
      d.untilAnswering();
    }
    expect(d.state.phase).toBe('finished');
    expect(d.summary?.gameMs).toBe(D);
    expect(d.now).toBe(3000 + D + feedbackMs);
  });

  it('a ✓ stamped after the end is ignored (the problem was dropped at T)', () => {
    const d = new Driver(sprint).start().untilAnswering();
    d.type(d.state.problem!.fact.answer);
    // No wake fires: the timer is late. A ✓ arrives at T + 5 ms.
    d.sleep(D + 5);
    const fx = d.send({ type: 'SUBMIT' });
    expect(d.state.phase).toBe('finished');
    expect(fx.map((e) => e.type)).toEqual(['finishGame']);
    expect(d.attempts).toEqual([]);
    expect(d.summary?.gameMs).toBe(D);
  });

  it('a ✓ at exactly T loses to the deadline; at T − 1 it counts', () => {
    const base = (at: number) =>
      runScript({
        config: sprint,
        seed: 9,
        events: [
          { at: 0, type: 'START' },
          { at: 3000, type: 'WAKE' },
          { at: 3001, type: 'DIGIT', digit: 1 },
          { at, type: 'SUBMIT' },
        ],
      });
    expect(base(3000 + D).state.phase).toBe('finished');
    expect(base(3000 + D - 1).state.phase).toBe('feedback');
  });

  it('a late WAKE never extends the game', () => {
    const d = new Driver(sprint, { wakeLatencyMs: 750 }).start().untilAnswering();
    // Shown at the countdown deadline (3000), not when the wake fired (3750).
    expect(d.now).toBe(3750);
    expect(d.state.problem?.shownAtNow).toBe(3000);
    d.answer(true, 1000);
    expect(d.attempts[0].responseMs).toBe(1750);
    d.untilAnswering();
    // Feedback ended at its deadline (4750 + 400), not at the late wake (5900).
    expect(d.now).toBe(5900);
    expect(d.state.problem?.shownAtNow).toBe(5150);
    expect(d.view.gameRemainingMs).toBe(D - 1750 - 750);
    d.advance(D);
    expect(d.state.phase).toBe('finished');
    expect(d.summary?.gameMs).toBe(D);
  });

  it('under-0.5 s rule: after feedback with less than 500 ms left the game ends instead of a new problem', () => {
    for (const [left, expected] of [
      [499, 'finished'],
      [500, 'answering'],
    ] as const) {
      const d = new Driver(sprint).start().untilAnswering();
      d.answer(true, D - left);
      d.advance(400);
      expect(d.state.phase).toBe(expected);
      if (expected === 'finished') {
        expect(d.summary?.gameMs).toBe(D - left);
        // No pick was wasted on a problem that will never show.
        expect(d.attempts.length).toBe(1);
      } else {
        d.advance(left);
        expect(d.state.phase).toBe('finished');
        expect(d.summary?.gameMs).toBe(D);
      }
    }
  });

  it('feedback that ends the game does not pick a next fact', () => {
    const d = new Driver(sprint).start().untilAnswering();
    d.answer(true, D - 100);
    expect(d.state.phase).toBe('feedback');
    expect(d.state.nextPick).toBeNull();
  });

  it('scheduleWake reports the game end while answering', () => {
    const d = new Driver({ ...sprint, durationSec: 600 }).start().untilAnswering();
    const fx = d.send({ type: 'DIGIT', digit: 2 });
    expect(fx).toEqual([{ type: 'scheduleWake', atNow: 3000 + 600_000 }]);
  });

  it('creates no interval and no timeout while a whole Sprint plays', () => {
    const si = jest.spyOn(global, 'setInterval');
    const st = jest.spyOn(global, 'setTimeout');
    const d = new Driver(sprint).start().untilAnswering();
    while (d.state.phase === 'answering') {
      if ((d.view.gameRemainingMs as number) <= 1500) {
        d.advance(d.view.gameRemainingMs as number);
        break;
      }
      d.answer(true, 1500);
      d.untilAnswering();
    }
    expect(d.state.phase).toBe('finished');
    expect(si).not.toHaveBeenCalled();
    expect(st).not.toHaveBeenCalled();
    si.mockRestore();
    st.mockRestore();
  });

  it('step never mutates its input state', () => {
    const d = new Driver(sprint).start().untilAnswering();
    const frozen = JSON.stringify(d.state);
    const s = d.state;
    step(s, { type: 'DIGIT', digit: 4, now: d.now });
    step(s, { type: 'SKIP', now: d.now + 10 });
    step(s, { type: 'PAUSE', now: d.now + 10, wallNow: 5 });
    step(s, { type: 'WAKE', now: d.now + D });
    expect(JSON.stringify(s)).toBe(frozen);
  });
});
