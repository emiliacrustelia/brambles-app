// Test fakes (not contracts): clocks for engine, store and timer tests (PLAN §6.4).
import type { Clock, WallClock } from '@/engine/ports';

/** Monotonic fake clock (§6.4). Starts at 0 unless told otherwise. */
export class FakeClock implements Clock {
  private t: number;
  constructor(start = 0) {
    this.t = start;
  }
  now(): number {
    return this.t;
  }
  advance(ms: number): void {
    if (ms < 0) throw new RangeError('a monotonic clock never goes back');
    this.t += ms;
  }
  set(t: number): void {
    if (t < this.t) throw new RangeError('a monotonic clock never goes back');
    this.t = t;
  }
}

/** Wall-clock fake. Unlike FakeClock it may jump backwards, as a device clock change does (§2.5). */
export class FakeWallClock implements WallClock {
  private t: number;
  constructor(start = Date.UTC(2026, 11, 6, 9, 0, 0)) {
    this.t = start;
  }
  now(): number {
    return this.t;
  }
  advance(ms: number): void {
    this.t += ms;
  }
  set(t: number): void {
    this.t = t;
  }
}
