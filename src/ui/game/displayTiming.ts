// Display scheduling for the timer bar and the m:ss readout (PLAN §6.9, A31, A33). Pure: given the
// time left, when does the next visible change happen? One timeout is set for that moment; there
// is never a fixed-interval timer. Grids are anchored at 0 ms remaining, so every second boundary
// is also a step boundary and one timeout serves both the bar and the readout.

/** Sprint and Versus bar steps per second (A31: 4-10, default 5; one constant). */
export const STEPS_PER_SECOND = 5;
export const STEP_MS = 1000 / STEPS_PER_SECOND;

/** Milliseconds until the time left next drops onto a lower multiple of `gridMs`; 0 when none is left. */
export function msToNextBoundary(remainingMs: number, gridMs: number): number {
  if (remainingMs <= 0) return 0;
  const next = (Math.ceil(remainingMs / gridMs) - 1) * gridMs;
  const delay = remainingMs - next;
  return delay > 0 ? delay : gridMs;
}

/** The fraction the bar shows in a stepped timer: time left rounded up to the step grid. */
export function steppedFraction(remainingMs: number, totalMs: number, stepMs: number = STEP_MS): number {
  if (totalMs <= 0 || remainingMs <= 0) return 0;
  return Math.min(1, (Math.ceil(remainingMs / stepMs) * stepMs) / totalMs);
}

export function exactFraction(remainingMs: number, totalMs: number): number {
  if (totalMs <= 0) return 0;
  return Math.max(0, Math.min(1, remainingMs / totalMs));
}

/** Whole seconds shown by the readout (rounded up, so it reads 0:00 only when time is out). */
export function displaySeconds(remainingMs: number): number {
  return Math.max(0, Math.ceil(remainingMs / 1000));
}

/** m:ss. */
export function formatClock(remainingMs: number): string {
  const total = displaySeconds(remainingMs);
  const s = total % 60;
  return `${Math.floor(total / 60)}:${s < 10 ? '0' : ''}${s}`;
}
