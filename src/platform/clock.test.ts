import { E2E_TIME_SCALE, createMonotonicClock, monotonicClock } from './clock';
import { E2E_WALL_SCALE, createWallClock, systemWallClock } from './wallClock';

function fakeRaw(start: number) {
  let t = start;
  return { now: () => t, set: (v: number) => void (t = v) };
}

describe('E2E time scale (C8 v5)', () => {
  it('is 10 on both clocks', () => {
    expect(E2E_TIME_SCALE).toBe(10);
    expect(E2E_WALL_SCALE).toBe(10);
  });

  it('is off unless the e2e flag is passed: the raw source is returned unchanged', () => {
    const raw = fakeRaw(1000);
    const mono = createMonotonicClock(false, raw.now);
    const wall = createWallClock(false, raw.now);
    raw.set(1500);
    expect(mono.now()).toBe(1500);
    expect(wall.now()).toBe(1500);
  });

  it('runs 10x from its anchor with the flag, and never goes backwards', () => {
    const raw = fakeRaw(1000);
    const mono = createMonotonicClock(true, raw.now);
    const wall = createWallClock(true, raw.now);
    expect(mono.now()).toBe(1000);
    raw.set(1100);
    expect(mono.now()).toBe(2000);
    expect(wall.now()).toBe(2000);
    raw.set(1200);
    expect(mono.now()).toBeGreaterThanOrEqual(2000);
  });

  it('the exported real clocks are unscaled in this (non-e2e) test environment', () => {
    expect(process.env.EXPO_PUBLIC_E2E).not.toBe('1');
    expect(Math.abs(systemWallClock.now() - Date.now())).toBeLessThan(1000);
    expect(Math.abs(monotonicClock.now() - performance.now())).toBeLessThan(1000);
  });
});
