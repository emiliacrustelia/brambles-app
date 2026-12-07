// Drives the Timer's `progress` shared value and the m:ss readout from one timeout at a time
// (PLAN §6.9, A31, A33). Sprint and Versus: `progress` is set in steps. Countdown: `withTiming`
// linearly to 0, with a second-boundary timeout for the readout only. Pausing (running = false)
// clears the timeout and cancels the animation; resuming restarts from the engine's remaining
// time, so the display cannot drift from the engine.
import { useEffect, useState } from 'react';
import { Easing, cancelAnimation, withTiming, type SharedValue } from 'react-native-reanimated';
import type { Clock } from '@/platform/types';
import { useReduceMotion } from '@/ui/motion/useReduceMotion';
import { STEP_MS, displaySeconds, exactFraction, msToNextBoundary, steppedFraction } from './displayTiming';

export interface PlayClockOptions {
  clock: Clock;
  progress: SharedValue<number>;
  totalMs: number;
  /** Engine value at the start of this answering segment. */
  remainingMs: number;
  running: boolean;
  /** 'stepped' for Sprint and Versus; 'continuous' for Countdown's per-problem bar. */
  mode: 'stepped' | 'continuous';
  stepMs?: number;
}

/** Returns the whole seconds left, for the readout; it changes only at second boundaries. */
export function usePlayClock({ clock, progress, totalMs, remainingMs, running, mode, stepMs = STEP_MS }: PlayClockOptions): number {
  const reduceMotion = useReduceMotion();
  const [seconds, setSeconds] = useState(() => displaySeconds(remainingMs));
  // Reduced motion: no continuous sweep, use the stepped bar.
  const stepped = mode === 'stepped' || reduceMotion;

  useEffect(() => {
    const base = clock.now();
    const left = () => remainingMs - (clock.now() - base);
    // `writeProgress` is false for Countdown ticks: assigning a plain value would cancel the
    // running withTiming and make the bar jump, so a tick updates the readout only.
    const show = (rem: number, writeProgress = true) => {
      if (writeProgress) progress.set(stepped ? steppedFraction(rem, totalMs, stepMs) : exactFraction(rem, totalMs));
      setSeconds(displaySeconds(rem));
    };

    if (!running) {
      cancelAnimation(progress);
      show(remainingMs);
      return undefined;
    }

    let handle: ReturnType<typeof setTimeout> | undefined;
    const grid = stepped ? stepMs : 1000;
    const schedule = (rem: number) => {
      const delay = msToNextBoundary(rem, grid);
      if (delay <= 0) return;
      handle = setTimeout(tick, Math.max(1, delay));
    };
    const tick = () => {
      handle = undefined;
      const rem = left();
      show(rem, stepped);
      schedule(rem);
    };

    show(remainingMs);
    if (!stepped && remainingMs > 0) {
      progress.set(withTiming(0, { duration: remainingMs, easing: Easing.linear }));
    }
    schedule(remainingMs);

    return () => {
      if (handle !== undefined) clearTimeout(handle);
      cancelAnimation(progress);
    };
  }, [clock, progress, totalMs, remainingMs, running, stepped, stepMs]);

  return seconds;
}
