import { FakeWallClock } from '../../test/fakes/clock';
import { createInMemoryRepos } from '../../test/fakes/repos';
import { FakeAppState } from '../../test/fakes/platform';
import { AppError } from '@/errors/codes';
import {
  EXTERNAL_SHEET_RETURN_GRACE_MS,
  GATE_IDLE_MS,
  bindGateToAppState,
  cooldownDurationMs,
  createAppStore,
} from './appStore';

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

// Developer decision 2026-12-13 (A15, §6.6): on Android the app's own share sheet and document
// picker are separate activities, so the app goes to 'background' while they show. That must not
// lock the gate; leaving the app from anywhere else still does, and the 5-minute idle rule holds.
describe('external sheets (share sheet, document picker)', () => {
  function android() {
    const s = setup();
    const appState = new FakeAppState();
    const off = bindGateToAppState(s.store, appState, { wallClock: s.wallClock, sheetsLeaveForeground: true });
    return { ...s, appState, off };
  }

  /** A sheet the test closes by hand: `close()` settles the adapter call. */
  function openSheet(store: ReturnType<typeof setup>['store']) {
    let close: (fail?: boolean) => void = () => undefined;
    const done = store.getState().withExternalSheet(
      () =>
        new Promise<string>((resolve, reject) => {
          close = (fail) => (fail ? reject(new AppError('EXPORT_WRITE_FAILED')) : resolve('closed'));
        }),
    );
    return { done, close: (fail?: boolean) => close(fail) };
  }

  it('regression: background then active around the share sheet keeps the gate unlocked', async () => {
    const { store, appState } = android();
    await store.getState().unlockGate();
    const result = await store.getState().withExternalSheet(async () => {
      appState.emit('background');
      appState.emit('active');
      return 42;
    });
    expect(result).toBe(42);
    expect(store.getState().isUnlocked()).toBe(true);
    expect(store.getState().externalSheets).toBe(0);
  });

  it('Android order: the call settles just before the active event, and nothing locks', async () => {
    const { store, appState, wallClock } = android();
    await store.getState().unlockGate();
    const sheet = openSheet(store);
    appState.emit('background');
    wallClock.advance(20_000);
    expect(store.getState().isUnlocked()).toBe(true);
    sheet.close();
    await sheet.done;
    // onActivityResult runs before onResume: the JS side still sees 'background' here.
    expect(store.getState().isUnlocked()).toBe(true);
    wallClock.advance(50);
    appState.emit('active');
    expect(store.getState().isUnlocked()).toBe(true);
  });

  it('background outside a sheet locks at once, also after a sheet has closed', async () => {
    const { store, appState } = android();
    await store.getState().unlockGate();
    appState.emit('background');
    expect(store.getState().isUnlocked()).toBe(false);
    appState.emit('active');
    await store.getState().unlockGate();
    await store.getState().withExternalSheet(async () => undefined);
    appState.emit('background');
    expect(store.getState().gateUnlockedUntil).toBeNull();
  });

  it('Home during the sheet (the call settles while the app is away) locks on return', async () => {
    const { store, appState, wallClock } = android();
    await store.getState().unlockGate();
    store.getState().grantStepUp('export');
    const sheet = openSheet(store);
    appState.emit('background');
    sheet.close();
    await sheet.done;
    wallClock.advance(EXTERNAL_SHEET_RETURN_GRACE_MS + 1);
    appState.emit('active');
    expect(store.getState().gateUnlockedUntil).toBeNull();
    expect(store.getState().stepUp).toBeNull();
  });

  it('a second background after the sheet settled away from the app locks at once', async () => {
    const { store, appState } = android();
    await store.getState().unlockGate();
    const sheet = openSheet(store);
    appState.emit('background');
    sheet.close();
    await sheet.done;
    appState.emit('inactive');
    appState.emit('background');
    expect(store.getState().gateUnlockedUntil).toBeNull();
  });

  it('away longer than the 5-minute idle limit inside the sheet locks on return', async () => {
    const { store, appState, wallClock } = android();
    await store.getState().unlockGate();
    const sheet = openSheet(store);
    appState.emit('background');
    wallClock.advance(GATE_IDLE_MS + 1);
    appState.emit('active');
    expect(store.getState().gateUnlockedUntil).toBeNull();
    sheet.close();
    await sheet.done;
    expect(store.getState().isUnlocked()).toBe(false);
  });

  it('away longer than 5 minutes, Android order (settles first), locks on return', async () => {
    const { store, appState, wallClock } = android();
    await store.getState().unlockGate();
    const sheet = openSheet(store);
    appState.emit('background');
    wallClock.advance(GATE_IDLE_MS + 1);
    sheet.close();
    await sheet.done;
    appState.emit('active');
    expect(store.getState().gateUnlockedUntil).toBeNull();
  });

  it('just under 5 minutes in the sheet stays unlocked; the idle window is not extended', async () => {
    const { store, appState, wallClock } = android();
    await store.getState().unlockGate();
    const sheet = openSheet(store);
    appState.emit('background');
    wallClock.advance(GATE_IDLE_MS - 1_000);
    sheet.close();
    await sheet.done;
    appState.emit('active');
    expect(store.getState().isUnlocked()).toBe(true);
    wallClock.advance(1_000);
    expect(store.getState().isUnlocked()).toBe(false);
  });

  it('overlapping calls: the window lasts until the last one settles', async () => {
    const { store, appState } = android();
    await store.getState().unlockGate();
    const a = openSheet(store);
    const b = openSheet(store);
    expect(store.getState().externalSheets).toBe(2);
    appState.emit('background');
    a.close();
    await a.done;
    expect(store.getState().externalSheets).toBe(1);
    appState.emit('background');
    expect(store.getState().isUnlocked()).toBe(true);
    appState.emit('active');
    b.close();
    await b.done;
    expect(store.getState().externalSheets).toBe(0);
    expect(store.getState().isUnlocked()).toBe(true);
    appState.emit('background');
    expect(store.getState().isUnlocked()).toBe(false);
  });

  it('a rejecting call ends the window and passes the rejection on', async () => {
    const { store, appState } = android();
    await store.getState().unlockGate();
    const sheet = openSheet(store);
    appState.emit('background');
    appState.emit('active');
    sheet.close(true);
    await expect(sheet.done).rejects.toMatchObject({ code: 'EXPORT_WRITE_FAILED' });
    expect(store.getState().externalSheets).toBe(0);
    expect(store.getState().isUnlocked()).toBe(true);
    appState.emit('background');
    expect(store.getState().isUnlocked()).toBe(false);
  });

  it('a call that throws synchronously also ends the window', async () => {
    const { store } = android();
    await expect(
      store.getState().withExternalSheet(() => {
        throw new AppError('EXPORT_WRITE_FAILED');
      }),
    ).rejects.toMatchObject({ code: 'EXPORT_WRITE_FAILED' });
    expect(store.getState().externalSheets).toBe(0);
  });

  it('a sheet does not unlock a locked gate', async () => {
    const { store, appState } = android();
    await store.getState().withExternalSheet(async () => {
      appState.emit('background');
      appState.emit('active');
    });
    expect(store.getState().isUnlocked()).toBe(false);
  });

  it('iOS (sheets in-process): a background during a sheet still locks at once', async () => {
    const { store, wallClock } = setup();
    const appState = new FakeAppState();
    const off = bindGateToAppState(store, appState, { wallClock, sheetsLeaveForeground: false });
    await store.getState().unlockGate();
    await store.getState().withExternalSheet(async () => {
      appState.emit('inactive');
      expect(store.getState().isUnlocked()).toBe(true);
      appState.emit('background');
    });
    expect(store.getState().isUnlocked()).toBe(false);
    off();
  });

  it('unbinding removes both subscriptions', async () => {
    const { store, appState, off } = android();
    await store.getState().unlockGate();
    const sheet = openSheet(store);
    appState.emit('background');
    off();
    expect(appState.listenerCount).toBe(0);
    sheet.close();
    await sheet.done;
    appState.emit('active');
    expect(store.getState().isUnlocked()).toBe(true);
  });
});
