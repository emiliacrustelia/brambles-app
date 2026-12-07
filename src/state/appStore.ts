// AppStore (contract C6; PLAN §6.5, §6.6, A15, A39). Wall-clock based. The gate unlock lives in
// memory only; the cooldown is read from and written to app_setting so it survives a restart.
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { GateFailures } from '@/db/types';
import type { AppStateAdapter } from '@/platform/types';
import type { AppStore, AppStoreDeps, GateCooldown, Notice, StepUpAction } from './types';

export const GATE_IDLE_MS = 300_000;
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
  }));
}

/** Locks the gate when the app leaves the foreground (A15). Returns the unsubscribe. */
export function bindGateToAppState(store: AppStoreApi, appState: AppStateAdapter): () => void {
  return appState.subscribe((next) => {
    if (next === 'background') store.getState().lock();
  });
}
