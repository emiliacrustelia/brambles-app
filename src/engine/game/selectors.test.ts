// view(): the play screen's read model (§8.2 Play, §6.9, A3).
import { Driver, newGame } from '../../../test/engine/driver';
import { view } from './selectors';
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
      pause: { pausedWallMs: 0, capMs: 600_000 },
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
    expect(d.view.pause).toEqual({ pausedWallMs: 9000, capMs: 600_000 });
  });

  it('is pure: reading the view never changes the state', () => {
    const d = new Driver(sprint).start().untilAnswering();
    const json = JSON.stringify(d.state);
    for (const t of [0, 3000, 50_000, 1e9]) view(d.state, t);
    expect(JSON.stringify(d.state)).toBe(json);
  });
});
