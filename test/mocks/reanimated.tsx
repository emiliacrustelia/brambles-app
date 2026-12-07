// A small Reanimated 4 stand-in for component tests (not a contract). The jest config has no
// Reanimated setup, so tests use:
//   jest.mock('react-native-reanimated', () => jest.requireActual('<relative>/test/mocks/reanimated'));
// It covers only what the UI uses: shared values with get/set, animated styles evaluated at
// render, instant timing/sequence results, and spies for withTiming, cancelAnimation and
// useReducedMotion. Real UI-thread behaviour is checked in the development build.
import { useState } from 'react';
import { View } from 'react-native';

// withTiming returns a tagged object so tests can tell an animation assignment from a plain write.
export const withTiming = jest.fn((to: number, config?: unknown) => ({ __timing: true as const, to, config }));
export const withSequence = jest.fn((...steps: unknown[]) => steps[steps.length - 1]);
export const cancelAnimation = jest.fn();
export const useReducedMotion = jest.fn(() => false);

export const Easing = {
  linear: (t: number) => t,
  bezier: (..._points: number[]) => (t: number) => t,
};

export function useSharedValue<T>(init: T) {
  const [box] = useState(() => {
    const b = {
      v: init,
      get: () => b.v,
      set: (x: T) => {
        b.v = x;
      },
      get value() {
        return b.v;
      },
      set value(x: T) {
        b.v = x;
      },
    };
    return b;
  });
  return box;
}

export function useAnimatedStyle<T>(fn: () => T): T {
  return fn();
}

const Animated = { View };
export default Animated;
