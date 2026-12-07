import { act, render, renderHook, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { cancelAnimation, useReducedMotion, withTiming } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { FakeClock } from '../../../test/fakes/clock';
import { BarTimer } from '../variants/Timer/BarTimer';
import { STEP_MS, formatClock, msToNextBoundary, steppedFraction } from './displayTiming';
import { usePlayClock } from './usePlayClock';

jest.mock('react-native-reanimated', () => jest.requireActual('../../../test/mocks/reanimated'));

/** A recording shared value: every set is one UI-thread update. */
function recorder(initial = 1) {
  const sets: number[] = [];
  const sv = {
    value: initial,
    get: () => sv.value,
    set: (x: number) => {
      sv.value = x;
      sets.push(x);
    },
  };
  return { sv: sv as unknown as SharedValue<number>, sets };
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

describe('displayTiming', () => {
  it('finds the next visible change on the grid', () => {
    expect(msToNextBoundary(10_000, 200)).toBe(200);
    expect(msToNextBoundary(9_950, 200)).toBe(150);
    expect(msToNextBoundary(0, 200)).toBe(0);
    expect(msToNextBoundary(1_300, 1000)).toBe(300);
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
    expect(STEP_MS).toBe(200);
    expect(maxTimers).toBeLessThanOrEqual(1);
    expect(setIntervalSpy).not.toHaveBeenCalled();
    expect(sv.value).toBe(0);
    // The readout changes once a second, at the second boundary: 10 changes in 10 s.
    const changes = seconds.filter((s, i) => i > 0 && s !== seconds[i - 1]);
    expect(changes).toHaveLength(10);
    expect(seconds[9]).toBe(9); // 1 s elapsed: 9 s left
    setIntervalSpy.mockRestore();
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
    const { sv, sets } = recorder();
    const { result } = await renderHook(() =>
      usePlayClock({ clock, progress: sv, totalMs: 10_000, remainingMs: 10_000, running: true, mode: 'continuous' }),
    );
    expect(withTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 10_000 }));
    const before = sets.length;
    await advance(clock, 3_000);
    expect(sets.length - before).toBeLessThanOrEqual(4); // one set per second boundary, not per step
    expect(result.current).toBe(7);
    expect(timers.live.size).toBeLessThanOrEqual(1);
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
