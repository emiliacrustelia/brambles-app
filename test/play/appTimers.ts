// Counts the timeouts the app's own code holds (PLAN §6.9, A33: one wake-up timer and at most one
// display timeout during play). Reanimated's and Worklets' test mocks drive animation frames with
// timeouts too; those are created from node_modules and are not counted. Install after
// `jest.useFakeTimers()`; call `restore()` in afterEach.
export interface AppTimerTracker {
  count(): number;
  restore(): void;
}

export function trackAppTimers(): AppTimerTracker {
  const realSet = global.setTimeout;
  const realClear = global.clearTimeout;
  const live = new Set<unknown>();

  const fromApp = (): boolean => {
    const frames = (new Error().stack ?? '').split('\n').slice(3);
    const caller = frames.find((f) => f.includes('/'));
    return caller !== undefined && !caller.includes('/node_modules/');
  };

  const wrappedSet = ((fn: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => {
    const app = fromApp();
    const handle: unknown = realSet(
      (...a: unknown[]) => {
        live.delete(handle);
        fn(...a);
      },
      ms,
      ...args,
    );
    if (app) live.add(handle);
    return handle;
  }) as unknown as typeof setTimeout;

  const wrappedClear = ((handle: unknown) => {
    live.delete(handle);
    realClear(handle as ReturnType<typeof setTimeout>);
  }) as typeof clearTimeout;

  global.setTimeout = wrappedSet;
  global.clearTimeout = wrappedClear;
  return {
    count: () => live.size,
    restore() {
      global.setTimeout = realSet;
      global.clearTimeout = realClear;
    },
  };
}
