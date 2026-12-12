// Drives the Timer's `progress` shared value and the m:ss readout from one timeout at a time
// (PLAN §6.9, A31, A33). Sprint and Versus: `progress` is set in steps. Countdown: `withTiming`
// linearly to 0, with a second-boundary timeout for the readout only. Pausing (running = false)
// clears the timeout and cancels the animation; resuming restarts from the engine's remaining
// time, so the display cannot drift from the engine.
import { useEffect, useRef, useState } from 'react';
import { Easing, cancelAnimation, withTiming, type SharedValue } from 'react-native-reanimated';
import { minuteCrossed } from '@/a11y/minutes';
import type { Clock } from '@/platform/types';
import { useReduceMotion } from '@/ui/motion/useReduceMotion';
import { TIMER_STEP_MS, delayToBoundary, displaySeconds, steppedFraction } from '@/engine/game/display';

/** Countdown's continuous bar: the exact fraction of time left, clamped to [0, 1]. */
function exactFraction(remainingMs: number, totalMs: number): number {
  if (totalMs <= 0) return 0;
  return Math.max(0, Math.min(1, remainingMs / totalMs));
}

export interface PlayClockOptions {
  clock: Clock;
  progress: SharedValue<number>;
  totalMs: number;
  /** Engine value at the start of this answering segment. */
  remainingMs: number;
  /**
   * Clock time at which `remainingMs` was read from the engine. The hook counts from here, not
   * from when its effect runs, so render-to-commit delay on a slow phone never shows as extra
   * time left. Defaults to the effect's own time.
   */
  asOf?: number;
  running: boolean;
  /** 'stepped' for Sprint and Versus; 'continuous' for Countdown's per-problem bar. */
  mode: 'stepped' | 'continuous';
  /** Sprint and Versus: called with the whole minutes left when the clock crosses a minute mark
   * (once-a-minute screen-reader announcement, §10.1). Rides the existing display timeout. */
  onMinute?: (minutes: number) => void;
}

// Timing comes from the engine's display helpers (src/engine/game/display.ts): one step grid
// (TIMER_STEPS_PER_SECOND = 5, so 200 ms) for the bar, whole seconds for the readout.
/** Returns the whole seconds left, for the readout; it changes only at second boundaries. */
export function usePlayClock({ clock, progress, totalMs, remainingMs, asOf, running, mode, onMinute }: PlayClockOptions): number {
  const reduceMotion = useReduceMotion();
  const lastRem = useRef<number | null>(null);
  // The lowest minute already announced: an engine value above the display's estimate must not
  // make the same mark announce twice.
  const lowestMinute = useRef(Infinity);
  const onMinuteRef = useRef(onMinute);
  useEffect(() => {
    onMinuteRef.current = onMinute;
  });
  const [seconds, setSeconds] = useState(() => displaySeconds(remainingMs));
  // Reduced motion: no continuous sweep, use the stepped bar.
  const minutes = mode === 'stepped';
  const stepped = minutes || reduceMotion;

  useEffect(() => {
    // Timestamps only: the time left is always the engine value minus the time since it was read.
    const base = asOf ?? clock.now();
    const left = () => remainingMs - Math.max(0, clock.now() - base);
    // `writeProgress` is false for Countdown ticks: assigning a plain value would cancel the
    // running withTiming and make the bar jump, so a tick updates the readout only.
    const show = (rem: number, writeProgress = true) => {
      if (writeProgress) progress.set(stepped ? steppedFraction(rem, totalMs) : exactFraction(rem, totalMs));
      setSeconds(displaySeconds(rem));
      if (minutes && writeProgress) {
        const m = lastRem.current === null ? null : minuteCrossed(lastRem.current, rem);
        lastRem.current = rem;
        if (m !== null && m < lowestMinute.current) {
          lowestMinute.current = m;
          onMinuteRef.current?.(m);
        }
      }
    };

    if (!running) {
      cancelAnimation(progress);
      show(remainingMs);
      return undefined;
    }

    let handle: ReturnType<typeof setTimeout> | undefined;
    const grid = stepped ? TIMER_STEP_MS : 1000;
    const schedule = (rem: number) => {
      const delay = delayToBoundary(rem, grid);
      if (delay === null) return;
      handle = setTimeout(tick, delay);
    };
    const tick = () => {
      handle = undefined;
      const rem = left();
      show(rem, stepped);
      schedule(rem);
    };

    const now = left();
    show(now);
    if (!stepped && now > 0) {
      progress.set(withTiming(0, { duration: now, easing: Easing.linear }));
    }
    schedule(now);

    return () => {
      if (handle !== undefined) clearTimeout(handle);
      cancelAnimation(progress);
    };
  }, [clock, progress, totalMs, remainingMs, asOf, running, stepped, minutes]);

  return seconds;
}
