// Startup sequence (PLAN §8.2 Startup, §6.7, §6.11 "Startup sweep"), run by app/_layout.tsx while
// the splash shows. The order is fixed:
//   1. open the database and migrate (a failure stops here: safe mode, typed code only);
//   2. sweep games left `in_progress` to `abandoned`, and delete leftover export files (A43);
//   3. wait for the bundled fonts (a font error only changes the typeface);
//   4. load the persisted gate cooldown and bind the gate to AppState (A15, A39);
//   5. read `last_profile_id`.
// The caller hides the splash once this resolves. Dependencies are injected so the order is tested.
import type { Repos } from '@/db/types';
import type { WallClock } from '@/engine/ports';
import { isAppError, type ErrorCode } from '@/errors/codes';
import { log } from '@/platform/log';
import type { AppStateAdapter } from '@/platform/types';
import { bindGateToAppState } from '@/state/appStore';
import { bindCheckpointToAppState } from './checkpointOnBackground';
import { createServices, type Services } from '../services';

export type OpenDatabase = () => Promise<
  { readonly ok: true; readonly repos: Repos } | { readonly ok: false; readonly code: ErrorCode }
>;

export interface StartupDeps {
  readonly openDatabase: OpenDatabase;
  readonly waitForFonts: () => Promise<void>;
  readonly wallClock: WallClock;
  readonly appState: AppStateAdapter;
  /** Launch sweep of leftover export files in the cache directory (A43). Never throws. */
  readonly sweepExports?: () => Promise<number>;
}

export type StartupResult =
  | {
      readonly ok: true;
      readonly services: Services;
      readonly lastProfileId: number | null;
      /** Removes the AppState binding (root unmount, or a retry). */
      readonly unbind: () => void;
    }
  | { readonly ok: false; readonly code: ErrorCode };

export async function runStartup(deps: StartupDeps): Promise<StartupResult> {
  const opened = await deps.openDatabase();
  if (!opened.ok) return { ok: false, code: opened.code };
  const { repos } = opened;
  let unbind: (() => void) | null = null;
  try {
    await repos.games.sweepInProgress();
    await deps.sweepExports?.().catch(() => 0);
    await deps.waitForFonts();
    const services = createServices(repos, deps.wallClock);
    await services.appStore.getState().loadCooldown();
    const unbindGate = bindGateToAppState(services.appStore, deps.appState);
    const unbindCheckpoint = bindCheckpointToAppState(repos, deps.appState); // A44
    unbind = () => {
      unbindGate();
      unbindCheckpoint();
    };
    const lastProfileId = await repos.settings.get('last_profile_id');
    if (lastProfileId !== null) services.appStore.getState().setActiveProfile(lastProfileId);
    return { ok: true, services, lastProfileId, unbind };
  } catch (e) {
    unbind?.();
    // Repositories throw typed AppErrors; anything else is reported as a failed open.
    const code: ErrorCode = isAppError(e) ? e.code : 'DB_OPEN_FAILED';
    log('error', isAppError(e) ? e : code);
    return { ok: false, code };
  }
}
