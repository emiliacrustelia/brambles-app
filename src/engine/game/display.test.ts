// Display timing (§6.9, §14.2 Display timing, A31, A33).
import * as fc from 'fast-check';

import { Driver } from '../../../test/engine/driver';
import {
  TIMER_STEPS_PER_SECOND,
  TIMER_STEP_MS,
  delayToBoundary,
  displaySeconds,
  formatClock,
  nextDisplayChangeMs,
  nextSecondDelay,
  nextStepDelay,
  steppedFraction,
  stonesLeft,
} from './display';
import { view } from './selectors';
import type { GameConfig } from './types';

describe('next-visible-change delay (A33)', () => {
  it('for any remaining time the delay is 1–1000 ms and lands exactly on the next second boundary', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 600_000 }), (r) => {
        const delay = nextSecondDelay(r) as number;
        expect(delay).toBeGreaterThanOrEqual(1);
        expect(delay).toBeLessThanOrEqual(1000);
        expect((r - delay) % 1000).toBe(0);
        // The readout changes exactly then, and not before.
        expect(formatClock(r - delay)).not.toBe(formatClock(r));
        expect(formatClock(r - delay + 1)).toBe(formatClock(r));
      }),
    );
  });

  it('fractional remaining times (performance.now) still land on the boundary', () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 600_000, noNaN: true }), (r) => {
        const delay = nextSecondDelay(r) as number;
        expect(delay).toBeGreaterThan(0);
        expect(delay).toBeLessThanOrEqual(1000);
        const landed = r - delay;
        const boundary = (Math.ceil(r / 1000) - 1) * 1000;
        if (r - boundary >= 1) {
          expect(Math.abs(landed - boundary)).toBeLessThan(1e-6);
        } else {
          // Under 1 ms past a boundary the delay is clamped to 1 ms (no 0 ms timeouts): it fires
          // just after the boundary, never before it, and the late timeout shows the right value.
          expect(delay).toBe(1);
          expect(landed).toBeLessThanOrEqual(boundary);
          expect(boundary - landed).toBeLessThan(1);
        }
      }),
    );
  });

  it('a remaining time under 1 ms past a boundary is clamped to a 1 ms delay', () => {
    expect(nextSecondDelay(1000.5)).toBe(1);
    expect(nextSecondDelay(59_000.25)).toBe(1);
    expect(nextSecondDelay(1.5)).toBe(1.5);
  });

  it('examples, and null once time is up', () => {
    expect(nextSecondDelay(180_000)).toBe(1000);
    expect(nextSecondDelay(179_999)).toBe(999);
    expect(nextSecondDelay(1)).toBe(1);
    expect(nextSecondDelay(0.25)).toBe(1); // clamped, never a 0 ms timeout
    expect(nextSecondDelay(0)).toBeNull();
    expect(nextSecondDelay(-5)).toBeNull();
    expect(delayToBoundary(450, 200)).toBe(50);
  });

  it('m:ss readout rounds up', () => {
    expect(formatClock(180_000)).toBe('3:00');
    expect(formatClock(179_001)).toBe('3:00');
    expect(formatClock(179_000)).toBe('2:59');
    expect(formatClock(59_001)).toBe('1:00');
    expect(formatClock(59_000)).toBe('0:59');
    expect(formatClock(1)).toBe('0:01');
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(600_000)).toBe('10:00');
    expect(displaySeconds(-1)).toBe(0);
    expect(stonesLeft(4001)).toBe(5);
  });
});

describe('stepped timer (A31)', () => {
  it('one constant, 4–10 steps a second, default 5', () => {
    expect(TIMER_STEPS_PER_SECOND).toBe(5);
    expect(TIMER_STEPS_PER_SECOND).toBeGreaterThanOrEqual(4);
    expect(TIMER_STEPS_PER_SECOND).toBeLessThanOrEqual(10);
    expect(TIMER_STEP_MS * TIMER_STEPS_PER_SECOND).toBe(1000);
  });

  it('the fraction falls monotonically from 1 to 0 and yields 4–10 steps a second for totals of 180–600 s', () => {
    fc.assert(
      fc.property(fc.integer({ min: 3, max: 10 }).map((m) => m * 60_000), fc.integer({ min: 0, max: 599 }), (total, sec) => {
        fc.pre(sec * 1000 < total);
        expect(steppedFraction(total, total)).toBe(1);
        expect(steppedFraction(0, total)).toBe(0);
        // Walk one second of remaining time ms by ms: the value never rises and changes 4–10 times.
        const from = total - sec * 1000;
        let prev = steppedFraction(from, total);
        let changes = 0;
        for (let r = from - 1; r >= from - 1000; r--) {
          const f = steppedFraction(r, total);
          expect(f).toBeLessThanOrEqual(prev);
          if (f !== prev) changes++;
          prev = f;
        }
        expect(changes).toBeGreaterThanOrEqual(4);
        expect(changes).toBeLessThanOrEqual(10);
      }),
      { numRuns: 40 },
    );
  });

  it('next step delay lands on the step grid, 1–200 ms', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 600_000 }), (r) => {
        const delay = nextStepDelay(r) as number;
        expect(delay).toBeGreaterThanOrEqual(1);
        expect(delay).toBeLessThanOrEqual(TIMER_STEP_MS);
        expect((r - delay) % TIMER_STEP_MS).toBe(0);
        expect(steppedFraction(r - delay, 600_000)).toBeLessThan(steppedFraction(r, 600_000));
      }),
    );
  });

  it('guards a zero total', () => {
    expect(steppedFraction(100, 0)).toBe(0);
  });
});

describe('nextDisplayChangeMs', () => {
  const sprint: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add'] };
  const countdown: GameConfig = { mode: 'countdown', perProblemSec: 5, focus: 'off', ops: ['add'] };

  it('3-2-1 each second; Sprint on the step grid; Countdown pebbles each second; nothing otherwise', () => {
    const d = new Driver(sprint).start();
    expect(nextDisplayChangeMs(view(d.state, 250))).toBe(750);
    d.untilAnswering();
    expect(nextDisplayChangeMs(view(d.state, 3050))).toBe(150);
    d.answer(true, 100);
    expect(nextDisplayChangeMs(d.view)).toBeNull();
    const c = new Driver(countdown).start().untilAnswering();
    expect(nextDisplayChangeMs(view(c.state, 3250))).toBe(750);
    c.pause();
    expect(nextDisplayChangeMs(c.view)).toBeNull();
  });

  it('a display timer that fires late never changes engine state; a UI loop driven by it creates no interval', () => {
    const si = jest.spyOn(global, 'setInterval');
    const d = new Driver(sprint).start().untilAnswering();
    const before = JSON.stringify(d.state);
    // Simulate the play screen: re-read the view at each next visible change, 37 ms late.
    let t = d.now;
    let reads = 0;
    let prevFraction = 1;
    for (;;) {
      const v = view(d.state, t);
      const delay = nextDisplayChangeMs(v);
      if (delay === null || v.gameRemainingMs === 0) break;
      const f = steppedFraction(v.gameRemainingMs as number, v.gameTotalMs as number);
      expect(f).toBeLessThanOrEqual(prevFraction);
      prevFraction = f;
      t += delay + 37;
      reads++;
    }
    expect(JSON.stringify(d.state)).toBe(before);
    expect(reads).toBeGreaterThan(180 * 4);
    expect(si).not.toHaveBeenCalled();
    si.mockRestore();
  });
});
