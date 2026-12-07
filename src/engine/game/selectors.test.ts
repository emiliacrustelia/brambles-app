// view(): the play screen's read model (§8.2 Play, §6.9, A3).
import * as fc from 'fast-check';

import { Driver, newGame } from '../../../test/engine/driver';
import { view } from './selectors';
import { step } from './step';
import type { GameConfig } from './types';

const sprint: GameConfig = { mode: 'sprint', durationSec: 240, focus: 'off', ops: ['add'] };
const countdown: GameConfig = { mode: 'countdown', perProblemSec: 6, focus: 'off', ops: ['add'] };
const versus: GameConfig = { mode: 'versus', npc: { preset: 'easy' }, focus: 'off', ops: ['add'] };

describe('view', () => {
  it('Ready Sprint', () => {
    expect(view(newGame(sprint), 0)).toEqual({
      phase: 'ready',
      mode: 'sprint',
      entry: '',
      canSubmit: false,
      problem: null,
      feedback: null,
      score: 0,
      right: 0,
      wrong: 0,
      skipped: 0,
      timedOut: 0,
      npc: null,
      countdownRemainingMs: null,
      gameRemainingMs: 240_000,
      gameTotalMs: 240_000,
      problemRemainingMs: null,
      problemTotalMs: null,
      progress: null,
      pause: { pausedWallMs: 0, capMs: 600_000, overCap: false },
      abandonReason: null,
    });
  });

  it('countdown and answering read remaining times from timestamps, clamped at 0', () => {
    const d = new Driver(sprint).start();
    expect(view(d.state, 1200).countdownRemainingMs).toBe(1800);
    expect(view(d.state, 5000).countdownRemainingMs).toBe(0); // due but not yet processed
    d.untilAnswering().type(12);
    const v = d.view;
    expect(v.problem).toEqual({ seq: 1, op: 'add', left: d.state.problem!.fact.left, right: d.state.problem!.fact.right });
    expect(v.entry).toBe('12');
    expect(v.canSubmit).toBe(true);
    expect(view(d.state, 3000 + 10_000).gameRemainingMs).toBe(230_000);
    expect(view(d.state, 3000 + 999_999).gameRemainingMs).toBe(0);
  });

  it('Countdown: per-problem time, progress and a timer that rests in feedback', () => {
    const d = new Driver(countdown).start();
    expect(d.view.progress).toEqual({ current: 1, total: 20 });
    expect(d.view.problemRemainingMs).toBeNull();
    expect(d.view.problemTotalMs).toBe(6000);
    expect(d.view.gameRemainingMs).toBeNull();
    d.untilAnswering();
    expect(view(d.state, 5000).problemRemainingMs).toBe(4000);
    expect(view(d.state, 50_000).problemRemainingMs).toBe(0);
    d.skip(2500);
    expect(view(d.state, d.now + 600).problemRemainingMs).toBe(3500);
    expect(d.view.progress).toEqual({ current: 1, total: 20 });
    d.untilAnswering();
    expect(d.view.progress).toEqual({ current: 2, total: 20 });
    d.pause();
    expect(d.view.progress).toEqual({ current: 2, total: 20 });
  });

  it('Versus: both scores and the leader; tie before START', () => {
    expect(view(newGame(versus), 0).npc).toEqual({ score: 0, leader: 'tie' });
    const d = new Driver(versus, { npc: [{ timeMs: 1000, outcome: 'right' }] }).start().untilAnswering();
    d.advance(1000);
    expect(d.view.npc).toEqual({ score: 3, leader: 'npc' });
    expect(d.view.gameTotalMs).toBe(300_000);
  });

  it('canContinue after 0.5 s of feedback; pause reports the wall-clock total', () => {
    const d = new Driver(sprint).start().untilAnswering();
    d.answer(false, 100);
    expect(view(d.state, d.now + 499).feedback?.canContinue).toBe(false);
    expect(view(d.state, d.now + 500).feedback?.canContinue).toBe(true);
    d.advance(1200).pause().advance(9000).resume();
    expect(d.view.pause).toEqual({ pausedWallMs: 9000, capMs: 600_000, overCap: false });
  });

  it('is pure: reading the view never changes the state', () => {
    const d = new Driver(sprint).start().untilAnswering();
    const json = JSON.stringify(d.state);
    for (const t of [0, 3000, 50_000, 1e9]) view(d.state, t);
    expect(JSON.stringify(d.state)).toBe(json);
  });
});

describe('view: pause cap with wallNow (§2.5, contracts v2 CR1)', () => {
  /** A Sprint paused once for 120 s (ended), then paused again at wall time `pausedAt`. */
  function pausedTwice(): Driver {
    const d = new Driver(sprint, { wallStart: 1_000_000 }).start().untilAnswering();
    d.pause().advance(120_000).resume().untilAnswering();
    d.advance(1000).pause();
    return d;
  }

  it('paused without wallNow: only ended pauses count', () => {
    const d = pausedTwice();
    d.wall.advance(500_000);
    expect(view(d.state, d.now).pause).toEqual({ pausedWallMs: 120_000, capMs: 600_000, overCap: false });
  });

  it('paused with wallNow: the running pause is included', () => {
    const d = pausedTwice();
    const startedAt = d.state.pauseStartedWall as number;
    expect(view(d.state, d.now, startedAt + 30_000).pause).toEqual({ pausedWallMs: 150_000, capMs: 600_000, overCap: false });
  });

  it('a negative wall delta (clock change) counts as 0', () => {
    const d = pausedTwice();
    const startedAt = d.state.pauseStartedWall as number;
    expect(view(d.state, d.now, startedAt - 3_600_000).pause).toEqual({ pausedWallMs: 120_000, capMs: 600_000, overCap: false });
  });

  it('exactly 600 000 ms is not over the cap; 600 001 is', () => {
    const d = pausedTwice();
    const startedAt = d.state.pauseStartedWall as number;
    expect(view(d.state, d.now, startedAt + 480_000).pause).toEqual({ pausedWallMs: 600_000, capMs: 600_000, overCap: false });
    expect(view(d.state, d.now, startedAt + 480_001).pause).toEqual({ pausedWallMs: 600_001, capMs: 600_000, overCap: true });
  });

  it('a phase other than paused ignores wallNow', () => {
    const d = new Driver(sprint).start();
    for (const reach of ['countdown', 'answering', 'feedback'] as const) {
      if (reach === 'answering') d.untilAnswering();
      if (reach === 'feedback') d.answer(true, 500);
      expect(d.state.phase).toBe(reach);
      expect(view(d.state, d.now, 1e12).pause).toEqual({ pausedWallMs: 0, capMs: 600_000, overCap: false });
    }
    expect(view(newGame(sprint), 0, 1e12).pause.overCap).toBe(false);
    const ended = new Driver(sprint).start().untilAnswering().pause().advance(700_000).resume();
    expect(ended.state.phase).toBe('abandoned');
    expect(view(ended.state, ended.now, 1e15).pause).toEqual({ pausedWallMs: 700_000, capMs: 600_000, overCap: true });
  });

  it('overCap is true exactly when RESUME at the same wall time abandons with pause_cap (fast-check)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 400_000 }), { maxLength: 3 }),
        fc.integer({ min: -1_000_000, max: 900_000 }),
        (endedPauses, delta) => {
          const d = new Driver(sprint).start().untilAnswering();
          for (const ms of endedPauses) {
            if (d.phase() !== 'answering') break;
            d.pause();
            d.wall.advance(ms);
            d.resume();
            if (d.phase() === 'countdown') d.untilAnswering();
          }
          if (d.phase() !== 'answering') return; // an earlier pause already hit the cap
          d.pause();
          const w = (d.state.pauseStartedWall as number) + delta;
          const v = view(d.state, d.now, w);
          const r = step(d.state, { type: 'RESUME', now: d.now, wallNow: w });
          const abandoned = r.state.phase === 'abandoned' && r.state.abandonReason === 'pause_cap';
          expect(v.pause.overCap).toBe(abandoned);
          // The two share one arithmetic, so the totals agree too.
          expect(r.state.pausedWallMs).toBe(v.pause.pausedWallMs);
        },
      ),
      { numRuns: 300 },
    );
  });
});
