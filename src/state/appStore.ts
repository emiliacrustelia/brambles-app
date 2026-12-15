// AppStore (contract C6; PLAN §6.5, §6.6, A15, A39). Wall-clock based. The gate unlock lives in
// memory only; the cooldown is read from and written to app_setting so it survives a restart.
// Changes here need the `human-reviewed` label.
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { GateFailures } from '@/db/types';
import type { WallClock } from '@/engine/ports';
import type { AppStateAdapter } from '@/platform/types';
import type {
  AppStore,
  AppStoreDeps,
  ExternalSheetReturnGraceMs,
  GateCooldown,
  GateIdleMs,
  Notice,
  StepUpAction,
} from './types';

export const GATE_IDLE_MS: GateIdleMs = 300_000;
/** C6 v2: see `ExternalSheetReturnGraceMs`. */
export const EXTERNAL_SHEET_RETURN_GRACE_MS: ExternalSheetReturnGraceMs = 2_000;
/** Cooldown after the 1st, 2nd and 3rd-or-later lockout (A39). */
export const COOLDOWN_MS = [30_000, 120_000, 600_000] as const;
export const MISSES_PER_LOCKOUT = 3;

const NO_FAILURES: GateFailures = { misses: 0, lockouts: 0 };

export function cooldownDurationMs(lockouts: number): number {
  if (lockouts <= 0) return 0;
  return COOLDOWN_MS[Math.min(lockouts, COOLDOWN_MS.length) - 1];
}

export type AppStoreApi = StoreApi<AppStore>;

export function createAppStore(deps: AppStoreDeps): AppStoreApi {
  const { wallClock, settings } = deps;
  let noticeId = 0;
  let loadPromise: Promise<void> | null = null;

  return createStore<AppStore>()((set, get) => ({
    activeProfileId: null,
    gateUnlockedUntil: null,
    lastInteractionAt: null,
    cooldown: { failures: NO_FAILURES, lockedUntil: null } as GateCooldown,
    stepUp: null,
    notices: [],
    externalSheets: 0,

    setActiveProfile(profileId) {
      set({ activeProfileId: profileId });
    },

    async unlockGate() {
      const now = wallClock.now();
      set({
        gateUnlockedUntil: now + GATE_IDLE_MS,
        lastInteractionAt: now,
        cooldown: { failures: NO_FAILURES, lockedUntil: null },
      });
      await settings.remove('gate_failures');
      await settings.remove('gate_locked_until');
    },

    lock() {
      set({ gateUnlockedUntil: null, lastInteractionAt: null, stepUp: null });
    },

    touch() {
      if (!get().isUnlocked()) return;
      const now = wallClock.now();
      set({ gateUnlockedUntil: now + GATE_IDLE_MS, lastInteractionAt: now });
    },

    isUnlocked() {
      const until = get().gateUnlockedUntil;
      if (until === null) return false;
      const now = wallClock.now();
      // A clock set back by more than the idle window must not extend an unlock.
      const last = get().lastInteractionAt;
      if (last !== null && now < last) return false;
      return now < until;
    },

    loadCooldown() {
      loadPromise = (async () => {
        const failures = (await settings.get('gate_failures')) ?? NO_FAILURES;
        const lockedUntil = (await settings.get('gate_locked_until')) ?? null;
        set({ cooldown: { failures, lockedUntil } });
      })();
      return loadPromise;
    },

    async recordGateFailure() {
      // Never start from the empty state before the saved escalation has been read (A39).
      await (loadPromise ?? get().loadCooldown());
      const { failures } = get().cooldown;
      let next: GateFailures = { misses: failures.misses + 1, lockouts: failures.lockouts };
      let lockedUntil = get().cooldown.lockedUntil;
      if (next.misses >= MISSES_PER_LOCKOUT) {
        next = { misses: 0, lockouts: failures.lockouts + 1 };
        lockedUntil = wallClock.now() + cooldownDurationMs(next.lockouts);
      }
      set({ cooldown: { failures: next, lockedUntil } });
      await settings.set('gate_failures', next);
      if (lockedUntil !== null) await settings.set('gate_locked_until', lockedUntil);
    },

    cooldownRemainingMs() {
      const { lockedUntil, failures } = get().cooldown;
      if (lockedUntil === null) return 0;
      const now = wallClock.now();
      const remaining = lockedUntil - now;
      if (remaining <= 0) return 0;
      const full = cooldownDurationMs(failures.lockouts);
      if (full > 0 && remaining > full) {
        // The clock was set back: restart the count from now so it ends within one full
        // duration, and save the corrected end time (A39). Mutated in place: this getter is
        // called while rendering, so it must not notify subscribers.
        const corrected = now + full;
        (get() as { cooldown: GateCooldown }).cooldown = { failures, lockedUntil: corrected };
        void settings.set('gate_locked_until', corrected);
        return full;
      }
      return remaining;
    },

    grantStepUp(action: StepUpAction) {
      set({ stepUp: action });
    },

    consumeStepUp(action: StepUpAction) {
      if (get().stepUp !== action) return false;
      set({ stepUp: null });
      return true;
    },

    pushNotice(notice) {
      const n: Notice = { ...notice, id: ++noticeId };
      set({ notices: [...get().notices, n] });
    },

    dismissNotice(id) {
      set({ notices: get().notices.filter((n) => n.id !== id) });
    },

    async withExternalSheet<T>(run: () => Promise<T>): Promise<T> {
      set({ externalSheets: get().externalSheets + 1 });
      try {
        return await run();
      } finally {
        set({ externalSheets: Math.max(0, get().externalSheets - 1) });
      }
    },
  }));
}

export interface GateBindingOptions {
  readonly wallClock: WallClock;
  /**
   * True where the app's own share sheet and document picker send the app to 'background'
   * (Android: expo-sharing's ACTION_SEND chooser and expo-document-picker's ACTION_OPEN_DOCUMENT
   * are separate activities started for a result). False where they are presented in-process
   * (iOS), so any background means the user left the app and locks at once, as before.
   */
  readonly sheetsLeaveForeground: boolean;
}

/**
 * Locks the gate when the app leaves the foreground (A15, §6.6). Returns the unsubscribe.
 *
 * With `sheetsLeaveForeground` (developer decision 2026-12-13): a background while an external
 * sheet is in flight (`withExternalSheet`) is deferred. When the last sheet settles, nothing locks
 * if the app is 'active'; otherwise the next 'active' must come within the return grace (Android
 * settles the call in onActivityResult, just before onResume), or the gate locks. Every return
 * re-checks the 5-minute idle limit, which the time in the sheet counts towards. A background
 * outside a sheet, or after a sheet settled away from the app, locks at once. Without options, or
 * with `sheetsLeaveForeground: false`, every background locks.
 */
export function bindGateToAppState(
  store: AppStoreApi,
  appState: AppStateAdapter,
  options?: GateBindingOptions,
): () => void {
  if (!options?.sheetsLeaveForeground) {
    return appState.subscribe((next) => {
      if (next === 'background') store.getState().lock();
    });
  }
  const { wallClock } = options;
  /** A background arrived inside a sheet and the app has not been 'active' since. */
  let deferred = false;
  /** Wall-clock time the last sheet settled while the app was still away; null otherwise. */
  let settledAwayAt: number | null = null;

  const lockIfIdle = () => {
    if (!store.getState().isUnlocked()) store.getState().lock();
  };

  const offAppState = appState.subscribe((next) => {
    if (next === 'background') {
      if (store.getState().externalSheets > 0) {
        deferred = true;
        return;
      }
      deferred = false;
      settledAwayAt = null;
      store.getState().lock();
      return;
    }
    if (next !== 'active') return;
    if (settledAwayAt !== null) {
      const away = wallClock.now() - settledAwayAt;
      settledAwayAt = null;
      deferred = false;
      // A clock set back is not a quick return.
      if (away < 0 || away > EXTERNAL_SHEET_RETURN_GRACE_MS) store.getState().lock();
      else lockIfIdle();
      return;
    }
    if (deferred) {
      deferred = false;
      lockIfIdle();
    }
  });

  const offStore = store.subscribe((state, prev) => {
    if (!deferred || !(prev.externalSheets > 0 && state.externalSheets === 0)) return;
    if (appState.current() === 'active') {
      deferred = false;
      lockIfIdle();
    } else {
      settledAwayAt = wallClock.now();
    }
  });

  return () => {
    offAppState();
    offStore();
  };
}
