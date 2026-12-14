import type { Clock, WallClock } from './types';

// C8 v7: the real clocks run in real time in every build. There is no time scale, and the e2e
// flag has no effect on time.

function loadClocks(): { mono: Clock; wall: WallClock } {
  let mono!: Clock;
  let wall!: WallClock;
  jest.isolateModules(() => {
    mono = jest.requireActual<typeof import('./clock')>('./clock').monotonicClock;
    wall = jest.requireActual<typeof import('./wallClock')>('./wallClock').systemWallClock;
  });
  return { mono, wall };
}

describe('real clocks (C8 v7)', () => {
  const savedFlag = process.env.EXPO_PUBLIC_E2E;

  afterEach(() => {
    jest.restoreAllMocks();
    if (savedFlag === undefined) delete process.env.EXPO_PUBLIC_E2E;
    else process.env.EXPO_PUBLIC_E2E = savedFlag;
  });

  it('track performance.now() and Date.now() in real time, and never go backwards', () => {
    const { mono, wall } = loadClocks();
    const m1 = mono.now();
    const w1 = wall.now();
    expect(Math.abs(m1 - performance.now())).toBeLessThan(1000);
    expect(Math.abs(w1 - Date.now())).toBeLessThan(1000);
    let prevM = m1;
    let prevW = w1;
    for (let i = 0; i < 1000; i++) {
      const m = mono.now();
      const w = wall.now();
      expect(m).toBeGreaterThanOrEqual(prevM);
      expect(w).toBeGreaterThanOrEqual(prevW);
      prevM = m;
      prevW = w;
    }
  });

  it.each([
    ['unset', undefined],
    ['1', '1'],
    ['true', 'true'],
  ])('return the raw source unchanged with the e2e flag %s at module load', (_label, flag) => {
    if (flag === undefined) delete process.env.EXPO_PUBLIC_E2E;
    else process.env.EXPO_PUBLIC_E2E = flag;
    let rawMono = 1000;
    let rawWall = 1_700_000_000_000;
    jest.spyOn(performance, 'now').mockImplementation(() => rawMono);
    jest.spyOn(Date, 'now').mockImplementation(() => rawWall);
    const { mono, wall } = loadClocks();
    expect(mono.now()).toBe(1000);
    expect(wall.now()).toBe(1_700_000_000_000);
    // A scaled clock would read anchor + 4000 × scale here.
    rawMono = 5000;
    rawWall += 4000;
    expect(mono.now()).toBe(5000);
    expect(wall.now()).toBe(1_700_000_004_000);
  });

  it('the clock modules export only the real clocks (no scale constant or factory)', () => {
    expect(Object.keys(jest.requireActual<Record<string, unknown>>('./clock'))).toEqual(['monotonicClock']);
    expect(Object.keys(jest.requireActual<Record<string, unknown>>('./wallClock'))).toEqual(['systemWallClock']);
  });
});
