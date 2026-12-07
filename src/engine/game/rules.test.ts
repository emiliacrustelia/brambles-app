import {
  CONTINUE_AFTER_MS,
  COUNTDOWN_MS,
  COUNTDOWN_PROBLEMS,
  MAX_ENTRY_DIGITS,
  MIN_PROBLEM_MS,
  PAUSE_CAP_MS,
  RIGHT_HOLD_MS,
  VERSUS_MS,
  gameTotalMs,
  overPauseCap,
  problemLimitMs,
} from './rules';

describe('play-loop numbers (§2.1–§2.7)', () => {
  it('match the plan', () => {
    expect(COUNTDOWN_MS).toBe(3000);
    expect(RIGHT_HOLD_MS).toBe(400);
    expect(CONTINUE_AFTER_MS).toBe(500);
    expect(MIN_PROBLEM_MS).toBe(500);
    expect(COUNTDOWN_PROBLEMS).toBe(20);
    expect(VERSUS_MS).toBe(300_000);
    expect(PAUSE_CAP_MS).toBe(600_000);
    expect(MAX_ENTRY_DIGITS).toBe(3);
  });

  it('game length per mode', () => {
    expect(gameTotalMs({ mode: 'sprint', durationSec: 240, focus: 'off', ops: ['add'] })).toBe(240_000);
    expect(gameTotalMs({ mode: 'versus', npc: { preset: 'easy' }, focus: 'off', ops: ['add'] })).toBe(300_000);
    expect(gameTotalMs({ mode: 'countdown', perProblemSec: 5, focus: 'off', ops: ['add'] })).toBeNull();
  });

  it('per-problem limit only in Countdown', () => {
    expect(problemLimitMs({ mode: 'countdown', perProblemSec: 7, focus: 'off', ops: ['add'] })).toBe(7000);
    expect(problemLimitMs({ mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add'] })).toBeNull();
  });

  it('the pause cap is strict: 10:00 allowed, 10:00.001 over (§2.5)', () => {
    expect(overPauseCap(600_000)).toBe(false);
    expect(overPauseCap(600_000.001)).toBe(true);
    expect(overPauseCap(600_001)).toBe(true);
    expect(overPauseCap(0)).toBe(false);
  });
});
