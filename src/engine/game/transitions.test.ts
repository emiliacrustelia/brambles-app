// Shared transitions: the edges not reached through ordinary play.
import { AppError } from '@/errors/codes';

import { Driver, newGame } from '../../../test/engine/driver';
import type { NpcModel } from '../ports';
import { finish, gameTimeAt, pausedWallTotalAt, playContinues, selectorFor, startNpc } from './transitions';
import type { Effect, GameConfig } from './types';

const sprint: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add'] };
const versus: GameConfig = { mode: 'versus', npc: { preset: 'hard' }, focus: 'off', ops: ['add'] };

describe('transitions', () => {
  it('selectorFor knows the bag; the adaptive selector is not built yet (inc2-01)', () => {
    expect(selectorFor('bag').kind).toBe('bag');
    expect(() => selectorFor('adaptive')).toThrow(AppError);
  });

  it('gameTimeAt adds the running segment only while answering', () => {
    const d = new Driver(sprint).start();
    expect(gameTimeAt(d.state, 99_999)).toBe(0);
    d.untilAnswering();
    expect(gameTimeAt(d.state, 4500)).toBe(1500);
  });

  it('playContinues: Sprint needs at least 500 ms left', () => {
    const s = newGame(sprint);
    expect(playContinues({ ...s, gameMsBefore: 179_500 })).toBe(true);
    expect(playContinues({ ...s, gameMsBefore: 179_501 })).toBe(false);
  });

  it('startNpc leaves non-Versus games alone', () => {
    const s = newGame(sprint);
    expect(startNpc(s, null as unknown as NpcModel)).toBe(s);
  });

  it('rejects an NPC model that returns a non-positive or non-finite time (no endless loop)', () => {
    for (const timeMs of [0, -5, Number.NaN, Infinity]) {
      const bad: NpcModel = {
        calibrate: () => ({ avgMs: 1, minMs: 1, maxMs: 1, mu: 0, sigma: 0, cdfMin: 0, cdfMax: 1, skip: 0, accuracy: 1 }),
        sample: (_p, _k, rng) => ({ sample: { timeMs, outcome: 'right' }, rng }),
      };
      expect(() => startNpc(newGame(versus), bad)).toThrow(AppError);
    }
  });

  it('finish reports zero NPC totals for a Versus game whose NPC never started', () => {
    const fx: Effect[] = [];
    finish(newGame(versus), fx);
    expect(fx).toEqual([
      { type: 'finishGame', summary: { score: 0, gameMs: 0, pausedMs: 0, npc: { score: 0, right: 0, wrong: 0, skipped: 0 }, versusResult: 'tie' } },
    ]);
  });

  it('rounds persisted times to whole ms but keeps exact timestamps in the state', () => {
    const d = new Driver(sprint).start();
    d.advance(3000.4); // performance.now() is fractional; the problem shows at the deadline, 3000
    d.advance(1000.3);
    d.send({ type: 'SKIP' }); // at 4000.7
    expect(d.attempts[0].responseMs).toBe(1001);
    expect(d.state.gameMsBefore).toBeCloseTo(1000.7, 6);
  });

  it('pausedWallTotalAt: ended pauses only when no pause is running; running delta clamped at 0', () => {
    const s = { ...newGame(sprint), pausedWallMs: 5000 };
    expect(pausedWallTotalAt(s, 1e12)).toBe(5000);
    const p = { ...s, phase: 'paused' as const, pauseStartedWall: 10_000 };
    expect(pausedWallTotalAt(p, 12_500)).toBe(7500);
    expect(pausedWallTotalAt(p, 9000)).toBe(5000);
  });
});
