// Startup sequence (PLAN §8.2 Startup, §6.7, §6.11 "Startup sweep"), run by app/_layout.tsx while
// the splash shows. The order is fixed:
//   1. open the database and migrate (a failure stops here: safe mode, typed code only);
//   2. sweep games left `in_progress` to `abandoned`, and delete leftover export files (A43);
//   3. wait for the bundled fonts (a font error only changes the typeface);
//   4. load the persisted gate cooldown and bind the gate to AppState (A15, A39);
//   5. read `last_profile_id`.
// A launch that finds the `restore_in_progress` marker set (A41) stops right after step 1 and
// starts in safe mode with `RESTORE_INTERRUPTED`; nothing is swept or loaded.
// The caller hides the splash once this resolves. Dependencies are injected so the order is tested.
import { currentUndo } from '@/db/backup/restoreJson';
import type { RawDatabase } from '@/db/client';
import type { Repos } from '@/db/types';
import type { WallClock } from '@/engine/ports';
import { isAppError, type ErrorCode } from '@/errors/codes';
import { log } from '@/platform/log';
import type { AppStateAdapter, UndoFilesAdapter } from '@/platform/types';
import { bindGateToAppState } from '@/state/appStore';
import { bindCheckpointToAppState } from './checkpointOnBackground';
import { createServices, type Services } from '../services';

export type OpenDatabase = () => Promise<
  | { readonly ok: true; readonly repos: Repos; readonly raw?: RawDatabase }
  | { readonly ok: false; readonly code: ErrorCode; readonly raw?: RawDatabase }
>;

/**
 * What safe mode works with (§6.7, A41, A43): the repositories when the database opened and
 * migrated (the interrupted-restore case), and the raw file access in every case.
 */
export interface Recovery {
  readonly repos: Repos | null;
  readonly raw: RawDatabase | null;
}

export interface StartupDeps {
  readonly openDatabase: OpenDatabase;
  readonly waitForFonts: () => Promise<void>;
  readonly wallClock: WallClock;
  readonly appState: AppStateAdapter;
  /** Launch sweep of leftover export files in the cache directory (A43). Never throws. */
  readonly sweepExports?: () => Promise<number>;
  /** Launch expiry of the 24-hour undo snapshot (A39). */
  readonly undoFiles?: UndoFilesAdapter;
  /**
   * True on Android: the app's own share sheet and document picker are separate activities and
   * send the app to 'background', which must not lock the gate (developer decision 2026-12-13,
   * `bindGateToAppState`). Absent or false: every background locks (iOS).
   */
  readonly sheetsLeaveForeground?: boolean;
}

export type StartupResult =
  | {
      readonly ok: true;
      readonly services: Services;
      readonly lastProfileId: number | null;
      /** Removes the AppState binding (root unmount, or a retry). */
      readonly unbind: () => void;
    }
  | { readonly ok: false; readonly code: ErrorCode; readonly recovery: Recovery };

export async function runStartup(deps: StartupDeps): Promise<StartupResult> {
  const opened = await deps.openDatabase();
  if (!opened.ok) return { ok: false, code: opened.code, recovery: { repos: null, raw: opened.raw ?? null } };
  const { repos } = opened;
  const recovery: Recovery = { repos, raw: opened.raw ?? null };
  try {
    // A41: a restore that did not finish leaves the marker set; safe mode, before anything else runs.
    if ((await repos.settings.get('restore_in_progress')) === true) {
      log('error', 'RESTORE_INTERRUPTED');
      return { ok: false, code: 'RESTORE_INTERRUPTED', recovery };
    }
  } catch (e) {
    const code: ErrorCode = isAppError(e) ? e.code : 'DB_OPEN_FAILED';
    log('error', code);
    return { ok: false, code, recovery };
  }
  let unbind: (() => void) | null = null;
  try {
    await repos.games.sweepInProgress();
    await deps.sweepExports?.().catch(() => 0);
    if (deps.undoFiles) await currentUndo({ undoFiles: deps.undoFiles, wallClock: deps.wallClock }).catch(() => null);
    await deps.waitForFonts();
    const services = createServices(repos, deps.wallClock);
    await services.appStore.getState().loadCooldown();
    const unbindGate = bindGateToAppState(services.appStore, deps.appState, {
      wallClock: deps.wallClock,
      sheetsLeaveForeground: deps.sheetsLeaveForeground ?? false,
    });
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
    return { ok: false, code, recovery };
  }
}
