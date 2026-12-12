import { act, render, renderHook, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { cancelAnimation, useReducedMotion, withTiming } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { FakeClock } from '../../../test/fakes/clock';
import { BarTimer } from '../variants/Timer/BarTimer';
import { TIMER_STEP_MS, TIMER_STEPS_PER_SECOND, delayToBoundary, formatClock, steppedFraction } from '@/engine/game/display';
import { usePlayClock } from './usePlayClock';

jest.mock('react-native-reanimated', () => jest.requireActual('../../../test/mocks/reanimated'));

/** A recording shared value: every set is one UI-thread update. */
function recorder(initial = 1) {
  const sets: number[] = [];
  /** Every write in order: a plain number (cancels a running animation) or a withTiming. */
  const writes: ({ kind: 'plain'; value: number } | { kind: 'timing'; to: number; duration: number })[] = [];
  const sv = {
    value: initial as unknown,
    get: () => sv.value,
    set: (x: unknown) => {
      sv.value = x;
      if (typeof x === 'number') {
        sets.push(x);
        writes.push({ kind: 'plain', value: x });
      } else {
        const t = x as { to: number; config: { duration: number } };
        writes.push({ kind: 'timing', to: t.to, duration: t.config.duration });
      }
    },
  };
  return { sv: sv as unknown as SharedValue<number>, sets, writes };
}

/**
 * Tracks outstanding play timeouts (delay >= 100 ms). The test renderer keeps its own short
 * timers, which `jest.getTimerCount()` would also count, so the play timers are tracked here.
 */
function trackPlayTimeouts() {
  const live = new Set<unknown>();
  const realSet = globalThis.setTimeout;
  const realClear = globalThis.clearTimeout;
  const setSpy = jest.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
    const id = realSet(() => {
      live.delete(id);
      fn();
    }, ms);
    if ((ms ?? 0) >= 100) live.add(id);
    return id;
  }) as never);
  const clearSpy = jest.spyOn(globalThis, 'clearTimeout').mockImplementation(((id: never) => {
    live.delete(id);
    realClear(id);
  }) as never);
  return {
    live,
    restore: () => {
      setSpy.mockRestore();
      clearSpy.mockRestore();
    },
  };
}

async function advance(clock: FakeClock, ms: number, onStep?: () => void) {
  for (let t = 0; t < ms; t += 100) {
    await act(async () => {
      clock.advance(100);
      jest.advanceTimersByTime(100);
    });
    onStep?.();
  }
}

describe('display timing (engine helpers used by the play UI)', () => {
  it('finds the next visible change on the grid', () => {
    expect(delayToBoundary(10_000, 200)).toBe(200);
    expect(delayToBoundary(9_950, 200)).toBe(150);
    expect(delayToBoundary(0, 200)).toBeNull();
    expect(delayToBoundary(1_300, 1000)).toBe(300);
  });
  it('keeps the one stepped-timer constant at 5 a second (A31)', () => {
    expect(TIMER_STEPS_PER_SECOND).toBe(5);
    expect(TIMER_STEP_MS).toBe(200);
  });
  it('rounds the stepped fraction up to the step grid and formats m:ss', () => {
    expect(steppedFraction(9_950, 10_000)).toBe(1);
    expect(steppedFraction(0, 10_000)).toBe(0);
    expect(formatClock(134_000)).toBe('2:14');
    expect(formatClock(9_001)).toBe('0:10');
    expect(formatClock(0)).toBe('0:00');
  });
});

describe('usePlayClock (A31, A33)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(withTiming).mockClear();
    jest.mocked(cancelAnimation).mockClear();
    jest.mocked(useReducedMotion).mockReturnValue(false);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('sets a stepped Sprint timer 4-10 times a second with one timeout, never an interval', async () => {
    const setIntervalSpy = jest.spyOn(globalThis, 'setInterval');
    const timers = trackPlayTimeouts();
    const clock = new FakeClock();
    const { sv, sets } = recorder();
    const { result } = await renderHook(() =>
      usePlayClock({ clock, progress: sv, totalMs: 10_000, remainingMs: 10_000, running: true, mode: 'stepped' }),
    );
    const seconds: number[] = [];
    let maxTimers = 0;
    await advance(clock, 10_000, () => {
      maxTimers = Math.max(maxTimers, timers.live.size);
      seconds.push(result.current);
    });
    const perSecond = sets.length / 10;
    expect(perSecond).toBeGreaterThanOrEqual(4);
    expect(perSecond).toBeLessThanOrEqual(10);
    expect(TIMER_STEP_MS).toBe(200);
    expect(maxTimers).toBeLessThanOrEqual(1);
    expect(setIntervalSpy).not.toHaveBeenCalled();
    expect(sv.value).toBe(0);
    // The readout changes once a second, at the second boundary: 10 changes in 10 s.
    const changes = seconds.filter((s, i) => i > 0 && s !== seconds[i - 1]);
    expect(changes).toHaveLength(10);
    expect(seconds[9]).toBe(9); // 1 s elapsed: 9 s left
    setIntervalSpy.mockRestore();
  });

  describe('onMinute (once-a-minute announcement, §10.1)', () => {
    type P = { remainingMs: number; asOf: number; running: boolean };
    async function setup(total: number, mode: 'stepped' | 'continuous' = 'stepped') {
      const clock = new FakeClock();
      const calls: number[] = [];
      const { sv } = recorder();
      const h = await renderHook(
        (p: P) => usePlayClock({ clock, progress: sv, totalMs: total, mode, onMinute: (m) => calls.push(m), ...p }),
        { initialProps: { remainingMs: total, asOf: clock.now(), running: false } },
      );
      const set = (p: Partial<P>) => act(async () => h.rerender({ remainingMs: total, asOf: clock.now(), running: true, ...p }));
      return { clock, calls, set };
    }

    it('a full 300 s Sprint announces exactly 4, 3, 2, 1 and uses at most one timeout and no interval', async () => {
      const setIntervalSpy = jest.spyOn(globalThis, 'setInterval');
      const timers = trackPlayTimeouts();
      const { clock, calls, set } = await setup(300_000);
      await set({ running: true });
      let maxTimers = 0;
      await advance(clock, 300_500, () => {
        maxTimers = Math.max(maxTimers, timers.live.size);
      });
      expect(calls).toEqual([4, 3, 2, 1]);
      expect(maxTimers).toBeLessThanOrEqual(1);
      expect(setIntervalSpy).not.toHaveBeenCalled();
      timers.restore();
    });

    it('announces a mark once across pause, resume and feedback segments', async () => {
      const { clock, calls, set } = await setup(130_000);
      await set({ remainingMs: 130_000 });
      await advance(clock, 10_100); // 119.9 s: 2:00 shown
      expect(calls).toEqual([2]);
      await set({ remainingMs: 119_900, running: false }); // paused
      await advance(clock, 5000);
      await set({ remainingMs: 119_900, running: true }); // resumed
      await advance(clock, 2000);
      expect(calls).toEqual([2]);
    });

    it('announces a mark that falls during a pause or feedback segment, once, when the clock resumes', async () => {
      const { clock, calls, set } = await setup(125_000);
      await set({});
      await advance(clock, 4_900); // 120.1 s
      await set({ remainingMs: 120_100, running: false });
      await set({ remainingMs: 119_500, running: true }); // engine has moved past the mark
      await advance(clock, 1000);
      expect(calls).toEqual([2]);
    });

    it('never repeats a minute when the engine value at a new segment is above the display estimate', async () => {
      const { clock, calls, set } = await setup(130_000);
      await set({});
      await advance(clock, 10_100); // 2:00 announced
      await set({ remainingMs: 120_050, running: false });
      await set({ remainingMs: 120_050, running: true });
      await advance(clock, 1000); // crosses 2:00 again
      expect(calls).toEqual([2]);
    });

    it('never calls onMinute in continuous (Countdown) mode', async () => {
      const { clock, calls, set } = await setup(130_000, 'continuous');
      await set({});
      await advance(clock, 130_000);
      expect(calls).toEqual([]);
    });
  });

  it('counts from the time the engine value was read (asOf), not from when the effect runs', async () => {
    // Device bug class (step 06): on a slow phone the effect commits tens of ms after the view was
    // read. Counting from the effect would show that delay as extra time left, every segment.
    const clock = new FakeClock();
    clock.advance(10_000);
    const { sv } = recorder();
    const asOf = clock.now() - 150; // the view was read 150 ms before this commit
    const { result } = await renderHook(() =>
      usePlayClock({ clock, progress: sv, totalMs: 20_000, remainingMs: 10_100, asOf, running: true, mode: 'stepped' }),
    );
    // Engine now: 10 100 − 150 = 9 950 ms left.
    expect(result.current).toBe(10);
    expect(sv.value).toBe(steppedFraction(9_950, 20_000));
    await advance(clock, 200); // past the 9 800 step boundary
    expect(sv.value).toBe(steppedFraction(9_750, 20_000));
    await advance(clock, 800); // 8 950 ms left
    expect(result.current).toBe(9);
  });

  it('a new segment with the same time left (the next Countdown problem) restarts the sweep', async () => {
    // Every Countdown problem starts at its full time. Without the reading time, batched renders
    // could leave the inputs unchanged and the hook would not restart for the next problem.
    const clock = new FakeClock();
    const { sv, writes } = recorder();
    const { rerender } = await renderHook(
      (p: { asOf: number }) =>
        usePlayClock({ clock, progress: sv, totalMs: 2_000, remainingMs: 2_000, asOf: p.asOf, running: true, mode: 'continuous' }),
      { initialProps: { asOf: clock.now() } },
    );
    await advance(clock, 3_200); // the problem ran out, then the hold
    await rerender({ asOf: clock.now() });
    expect(writes.slice(-2)).toEqual([
      { kind: 'plain', value: 1 },
      { kind: 'timing', to: 0, duration: 2_000 },
    ]);
  });

  it('Countdown with asOf in the past sweeps only the time actually left', async () => {
    const clock = new FakeClock();
    clock.advance(5_000);
    const { sv, writes } = recorder();
    await renderHook(() =>
      usePlayClock({ clock, progress: sv, totalMs: 10_000, remainingMs: 10_000, asOf: clock.now() - 120, running: true, mode: 'continuous' }),
    );
    expect(writes.slice(-2)).toEqual([
      { kind: 'plain', value: 0.988 },
      { kind: 'timing', to: 0, duration: 9_880 },
    ]);
  });

  it('pause clears the step timeout and cancels the animation; resume restarts from the engine value', async () => {
    const timers = trackPlayTimeouts();
    const clock = new FakeClock();
    const { sv, sets } = recorder();
    const { rerender } = await renderHook(
      (p: { running: boolean; remainingMs: number }) =>
        usePlayClock({ clock, progress: sv, totalMs: 10_000, remainingMs: p.remainingMs, running: p.running, mode: 'stepped' }),
      { initialProps: { running: true, remainingMs: 10_000 } },
    );
    await advance(clock, 2_000);
    expect(timers.live.size).toBe(1);

    await rerender({ running: false, remainingMs: 8_000 });
    expect(timers.live.size).toBe(0);
    expect(cancelAnimation).toHaveBeenCalled();
    const frozen = sets.length;
    await advance(clock, 3_000);
    expect(sets.length).toBe(frozen);
    expect(sv.value).toBe(0.8);

    await rerender({ running: true, remainingMs: 8_000 });
    await advance(clock, 1_000);
    expect(sv.value).toBe(0.7);
  });

  it('Countdown animates continuously with withTiming and ticks the readout once a second', async () => {
    const timers = trackPlayTimeouts();
    const clock = new FakeClock();
    const { sv, writes } = recorder();
    const { result } = await renderHook(() =>
      usePlayClock({ clock, progress: sv, totalMs: 10_000, remainingMs: 10_000, running: true, mode: 'continuous' }),
    );
    expect(withTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 10_000 }));
    const before = writes.length;
    await advance(clock, 3_000);
    // Ticks update the readout only: a plain write would cancel the sweep and make the bar jump.
    expect(writes.length).toBe(before);
    expect(result.current).toBe(7);
    expect(timers.live.size).toBeLessThanOrEqual(1);
  });

  it('Countdown never writes a plain value while the sweep runs; pause then resume restarts withTiming from the engine fraction', async () => {
    const clock = new FakeClock();
    const { sv, writes } = recorder();
    const { rerender } = await renderHook(
      (p: { running: boolean; remainingMs: number }) =>
        usePlayClock({ clock, progress: sv, totalMs: 10_000, remainingMs: p.remainingMs, running: p.running, mode: 'continuous' }),
      { initialProps: { running: true, remainingMs: 10_000 } },
    );
    await advance(clock, 4_000);
    const lastTiming = writes.map((w) => w.kind).lastIndexOf('timing');
    expect(lastTiming).toBe(writes.length - 1); // nothing after withTiming started
    expect(writes[lastTiming]).toEqual({ kind: 'timing', to: 0, duration: 10_000 });

    await rerender({ running: false, remainingMs: 6_000 });
    expect(cancelAnimation).toHaveBeenCalled();
    expect(writes[writes.length - 1]).toEqual({ kind: 'plain', value: 0.6 });

    await rerender({ running: true, remainingMs: 6_000 });
    expect(writes.slice(-2)).toEqual([
      { kind: 'plain', value: 0.6 }, // start fraction for the new sweep
      { kind: 'timing', to: 0, duration: 6_000 },
    ]);
    const n = writes.length;
    await advance(clock, 3_000);
    expect(writes.length).toBe(n);
  });

  it('with reduced motion Countdown falls back to stepped updates (no continuous sweep)', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    const clock = new FakeClock();
    const { sv } = recorder();
    await renderHook(() => usePlayClock({ clock, progress: sv, totalMs: 10_000, remainingMs: 10_000, running: true, mode: 'continuous' }));
    expect(withTiming).not.toHaveBeenCalled();
  });
});

describe('BarTimer', () => {
  it('animates transform scaleX and never width; never changes colour with progress', async () => {
    const { sv } = recorder(0.5);
    await render(<BarTimer totalMs={1000} remainingMs={500} running progress={sv} accessibilityLabel="5 seconds left" />);
    const fill = StyleSheet.flatten(screen.getByTestId('bar-timer-fill').props.style);
    expect(fill.transform).toEqual([{ scaleX: 0.5 }]);
    expect(fill).not.toHaveProperty('width');
    expect(fill.transformOrigin).toBe('left center');
    expect(screen.getByRole('timer', { name: '5 seconds left' })).toBeTruthy();
  });
});
