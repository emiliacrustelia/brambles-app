// Pure motion decisions, so reduce-motion behaviour is testable without a renderer (PLAN §6.9).
import type { Theme } from '@/theme/themes';

export type MotionPlan =
  | { kind: 'hop'; distance: number; durationMs: number }
  | { kind: 'fade'; durationMs: number }
  | { kind: 'none' };

/** The most movement any theme uses is one 4 px hop (§2.1). */
export const HOP_DISTANCE = 4;

/** Answer feedback: one hop, or the theme's reduced-motion replacement. */
export function feedbackMotionPlan(theme: Theme, reduceMotion: boolean): MotionPlan {
  if (reduceMotion) {
    return theme.motion.reducedMotion === 'fade'
      ? { kind: 'fade', durationMs: theme.motion.durations.transition }
      : { kind: 'none' };
  }
  return { kind: 'hop', distance: HOP_DISTANCE, durationMs: theme.motion.durations.feedback };
}

export type CountdownPlan = { scale: boolean; durationMs: number };

/** 3-2-1: a calm fade per number; a gentle scale-in only when motion is allowed. */
export function countdownMotionPlan(theme: Theme, reduceMotion: boolean): CountdownPlan {
  return { scale: !reduceMotion, durationMs: theme.motion.durations.transition };
}
