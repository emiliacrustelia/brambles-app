// Deadline computation and processing (§2.7 engine contract and deadline table, §5.4).
import { Driver, newGame } from '../../../test/engine/driver';
import { ScriptedNpcModel } from '../../../test/fakes/npc';
import { nextDeadline, pendingDeadlines, processDue } from './deadlines';
import type { Effect, GameConfig } from './types';

const sprint: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add'] };
const versus: GameConfig = { mode: 'versus', npc: { preset: 'easy' }, focus: 'off', ops: ['add'] };
const countdown: GameConfig = { mode: 'countdown', perProblemSec: 2, focus: 'off', ops: ['add'] };
const npc = new ScriptedNpcModel([{ timeMs: 4000, outcome: 'right' }]);

describe('pendingDeadlines', () => {
  it('none in Ready, Paused, Finished or Abandoned', () => {
    expect(pendingDeadlines(newGame(sprint))).toEqual([]);
    expect(nextDeadline(newGame(sprint))).toBeNull();
    const d = new Driver(sprint).start().untilAnswering().pause();
    expect(pendingDeadlines(d.state)).toEqual([]);
    d.end();
    expect(pendingDeadlines(d.state)).toEqual([]);
  });

  it('countdown end, feedback end, Mode 2 limit, game end, NPC event', () => {
    const c = new Driver(countdown, { holdMs: 1250 }).start();
    expect(pendingDeadlines(c.state)).toEqual([{ at: 3000, kind: 'countdownEnd' }]);
    c.untilAnswering();
    expect(pendingDeadlines(c.state)).toEqual([{ at: 5000, kind: 'problemLimit' }]);
    c.skip(500);
    expect(pendingDeadlines(c.state)).toEqual([{ at: 3500 + 1250, kind: 'feedbackEnd' }]);

    const v = new Driver(versus, { npc: [{ timeMs: 4000, outcome: 'right' }] }).start().untilAnswering();
    expect(pendingDeadlines(v.state)).toEqual([
      { at: 7000, kind: 'npcEvent' },
      { at: 303_000, kind: 'gameEnd' },
    ]);
  });

  it('an NPC event at exactly 300 s comes before the game end at the same instant; after 300 s it is not pending', () => {
    const at300 = new Driver(versus, { npc: [{ timeMs: 300_000, outcome: 'right' }] }).start().untilAnswering();
    expect(pendingDeadlines(at300.state).map((d) => d.kind)).toEqual(['npcEvent', 'gameEnd']);
    at300.advance(300_000);
    expect(at300.summary?.npc?.right).toBe(1);

    const after = new Driver(versus, { npc: [{ timeMs: 300_001, outcome: 'right' }] }).start().untilAnswering();
    expect(pendingDeadlines(after.state).map((d) => d.kind)).toEqual(['gameEnd']);
  });
});

describe('processDue', () => {
  it('returns the same state when nothing is due', () => {
    const s = new Driver(sprint).start().state;
    const fx: Effect[] = [];
    expect(processDue(s, 2999, npc, fx)).toBe(s);
    expect(fx).toEqual([]);
  });

  it('processes every due deadline in time order, each at its own time', () => {
    // One very late wake: countdown end at 3000 shows a problem, the game ends at 183 000.
    const s = new Driver(sprint).start().state;
    const fx: Effect[] = [];
    const out = processDue(s, 1_000_000, npc, fx);
    expect(out.phase).toBe('finished');
    expect(fx).toEqual([{ type: 'finishGame', summary: { score: 0, gameMs: 180_000, pausedMs: 0, npc: null, versusResult: null } }]);
  });

  it('a late wake in Countdown processes every timeout in turn', () => {
    const s = new Driver(countdown, { holdMs: 1200 }).start().state;
    const fx: Effect[] = [];
    // Problems time out at 5000, 8200, 11 400 (2 s each plus 1.2 s feedback).
    const out = processDue(s, 11_400, npc, fx);
    const attempts = fx.flatMap((e) => (e.type === 'persistAttempt' ? [e.attempt] : []));
    expect(attempts.map((a) => [a.seq, a.outcome, a.shownAtMs, a.responseMs])).toEqual([
      [1, 'timed_out', 0, 2000],
      [2, 'timed_out', 2000, 2000],
      [3, 'timed_out', 4000, 2000],
    ]);
    expect(out.phase).toBe('feedback');
    expect(out.feedback?.startedAtNow).toBe(11_400);
  });

  it('applies NPC events before an event in the same step', () => {
    const d = new Driver(versus, { npc: [{ timeMs: 1000, outcome: 'right' }] }).start().untilAnswering();
    d.sleep(5500);
    d.send({ type: 'SKIP' });
    expect(d.state.npc?.right).toBe(5);
    expect(d.state.npc?.nextAt).toBe(6000);
  });
});
