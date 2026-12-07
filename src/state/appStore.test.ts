import { FakeWallClock } from '../../test/fakes/clock';
import { createInMemoryRepos } from '../../test/fakes/repos';
import { FakeAppState } from '../../test/fakes/platform';
import { GATE_IDLE_MS, bindGateToAppState, cooldownDurationMs, createAppStore } from './appStore';

function setup() {
  const wallClock = new FakeWallClock();
  wallClock.set(1_000_000);
  const repos = createInMemoryRepos({ wallClock });
  const store = createAppStore({ wallClock, settings: repos.settings });
  return { wallClock, repos, store };
}

async function miss(store: ReturnType<typeof setup>['store'], n: number) {
  for (let i = 0; i < n; i++) await store.getState().recordGateFailure();
}

describe('gate cooldown (A39)', () => {
  it('uses 30 s, 2 min, then 10 min from the third lockout on', () => {
    expect([1, 2, 3, 4, 9].map(cooldownDurationMs)).toEqual([30_000, 120_000, 600_000, 600_000, 600_000]);
  });

  it('two misses do nothing; the third starts 30 s', async () => {
    const { store } = setup();
    await miss(store, 2);
    expect(store.getState().cooldownRemainingMs()).toBe(0);
    await miss(store, 1);
    expect(store.getState().cooldownRemainingMs()).toBe(30_000);
  });

  it('escalates 30 s, 2 min, 10 min and stays at 10 min', async () => {
    const { store, wallClock } = setup();
    const seen: number[] = [];
    for (let round = 0; round < 4; round++) {
      await miss(store, 3);
      const r = store.getState().cooldownRemainingMs();
      seen.push(r);
      wallClock.advance(r + 1);
      expect(store.getState().cooldownRemainingMs()).toBe(0);
    }
    expect(seen).toEqual([30_000, 120_000, 600_000, 600_000]);
  });

  it('the count down follows the wall clock', async () => {
    const { store, wallClock } = setup();
    await miss(store, 3);
    wallClock.advance(10_000);
    expect(store.getState().cooldownRemainingMs()).toBe(20_000);
  });

  it('escalation and end time survive a restart', async () => {
    const { store, wallClock, repos } = setup();
    await miss(store, 3);
    wallClock.advance(31_000);
    await miss(store, 3); // second lockout: 2 min
    wallClock.advance(20_000);

    const restarted = createAppStore({ wallClock, settings: repos.settings });
    expect(restarted.getState().cooldownRemainingMs()).toBe(0); // not loaded yet
    await restarted.getState().loadCooldown();
    expect(restarted.getState().cooldownRemainingMs()).toBe(100_000);
    expect(restarted.getState().cooldown.failures).toEqual({ misses: 0, lockouts: 2 });

    wallClock.advance(101_000);
    await miss(restarted, 3);
    expect(restarted.getState().cooldownRemainingMs()).toBe(600_000);
  });

  it('a clock set back shows the full cooldown, then counts down within that duration', async () => {
    const { store, wallClock, repos } = setup();
    await miss(store, 3);
    wallClock.advance(-3_600_000);
    const backNow = wallClock.now();
    expect(store.getState().cooldownRemainingMs()).toBe(30_000);
    // The corrected end time is saved, so a restart agrees.
    await Promise.resolve();
    expect(await repos.settings.get('gate_locked_until')).toBe(backNow + 30_000);
    wallClock.advance(10_000);
    expect(store.getState().cooldownRemainingMs()).toBe(20_000);
    wallClock.advance(20_000);
    expect(store.getState().cooldownRemainingMs()).toBe(0);
  });

  it('a miss before the saved cooldown has loaded keeps the saved escalation', async () => {
    const { wallClock, repos } = setup();
    await repos.settings.set('gate_failures', { misses: 2, lockouts: 1 });
    const fresh = createAppStore({ wallClock, settings: repos.settings });
    await fresh.getState().recordGateFailure(); // no loadCooldown() call first
    expect(fresh.getState().cooldown.failures).toEqual({ misses: 0, lockouts: 2 });
    expect(fresh.getState().cooldownRemainingMs()).toBe(120_000);
  });

  it('a correct entry clears failures and the cooldown, in memory and in settings', async () => {
    const { store, repos } = setup();
    await miss(store, 3);
    await store.getState().unlockGate();
    expect(store.getState().cooldownRemainingMs()).toBe(0);
    expect(store.getState().cooldown.failures).toEqual({ misses: 0, lockouts: 0 });
    expect(await repos.settings.get('gate_failures')).toBeNull();
    expect(await repos.settings.get('gate_locked_until')).toBeNull();
  });
});

describe('gate unlock (A15)', () => {
  it('unlocks for 5 minutes idle and locks after', async () => {
    const { store, wallClock } = setup();
    expect(store.getState().isUnlocked()).toBe(false);
    await store.getState().unlockGate();
    expect(store.getState().isUnlocked()).toBe(true);
    wallClock.advance(GATE_IDLE_MS - 1);
    expect(store.getState().isUnlocked()).toBe(true);
    wallClock.advance(2);
    expect(store.getState().isUnlocked()).toBe(false);
  });

  it('interaction extends the unlock; an expired unlock cannot be extended', async () => {
    const { store, wallClock } = setup();
    await store.getState().unlockGate();
    wallClock.advance(200_000);
    store.getState().touch();
    wallClock.advance(200_000);
    expect(store.getState().isUnlocked()).toBe(true);
    wallClock.advance(GATE_IDLE_MS);
    store.getState().touch();
    expect(store.getState().isUnlocked()).toBe(false);
  });

  it('locks when the app goes to the background, not on inactive', async () => {
    const { store } = setup();
    const appState = new FakeAppState();
    const off = bindGateToAppState(store, appState);
    await store.getState().unlockGate();
    appState.emit('inactive');
    expect(store.getState().isUnlocked()).toBe(true);
    appState.emit('background');
    expect(store.getState().isUnlocked()).toBe(false);
    off();
    expect(appState.listenerCount).toBe(0);
  });

  it('the unlock is never written to settings', async () => {
    const { store, repos } = setup();
    await store.getState().unlockGate();
    expect(repos.tables.settings.size).toBe(0);
  });
});

describe('step-up grant', () => {
  it('allows exactly one action, once', () => {
    const { store } = setup();
    store.getState().grantStepUp('export');
    expect(store.getState().consumeStepUp('reset')).toBe(false);
    expect(store.getState().consumeStepUp('export')).toBe(true);
    expect(store.getState().consumeStepUp('export')).toBe(false);
  });

  it('locking drops a pending grant', () => {
    const { store } = setup();
    store.getState().grantStepUp('restore');
    store.getState().lock();
    expect(store.getState().consumeStepUp('restore')).toBe(false);
  });
});
