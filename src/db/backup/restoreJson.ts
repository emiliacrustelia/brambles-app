// Restore, undo and the destructive actions that write an undo snapshot first (PLAN §7.5 check 6,
// A39, A41, §6.7). The order for every replace is fixed: snapshot, then the `restore_in_progress`
// marker, then `replaceAll` (one transaction plus the foreign-key check), then clear the marker.
// A launch that finds the marker set starts in safe mode (startup.ts). Errors carry codes only;
// file contents, nicknames and counts never reach a log.
import type { WallClock } from '@/engine/ports';
import { AppError, isAppError } from '@/errors/codes';
import type { UndoFilesAdapter, UndoSnapshotFile } from '@/platform/types';
import type { BackupRows, Repos } from '../types';
import { takeSnapshot } from './snapshot';
import { validateBackup, type RestoreRejection } from './validateBackup';

/** A39: Undo last change is offered for 24 hours; the snapshot is deleted after that. */
export const UNDO_TTL_MS = 24 * 60 * 60 * 1000;

export interface RestoreDeps {
  readonly repos: Pick<Repos, 'backup' | 'settings' | 'profiles'>;
  readonly undoFiles: UndoFilesAdapter;
  readonly wallClock: WallClock;
  readonly appVersion: string;
  /** Delete all also empties diagnostics.db (§6.13). Never throws. */
  readonly clearDiagnostics?: () => Promise<void>;
}

/**
 * Writes the undo snapshot of the current data (replacing the last one). Rejects with
 * `UNDO_WRITE_FAILED` (or `DB_WRITE_FAILED` when the read fails); the caller then must not go on.
 */
export async function writeUndoSnapshot(deps: RestoreDeps): Promise<void> {
  const now = deps.wallClock.now();
  const file = await takeSnapshot(deps.repos, now, deps.appVersion);
  await deps.undoFiles.write(now, JSON.stringify(file));
}

/** Marker, replaceAll, marker cleared. A failed replace rolled back, so the marker is cleared too. */
async function replaceWithMarker(deps: RestoreDeps, rows: BackupRows): Promise<void> {
  await deps.repos.settings.set('restore_in_progress', true);
  try {
    await deps.repos.backup.replaceAll(rows);
  } catch (e) {
    await deps.repos.settings.remove('restore_in_progress').catch(() => undefined);
    throw isAppError(e) ? e : new AppError('DB_WRITE_FAILED');
  }
  await deps.repos.settings.remove('restore_in_progress');
}

export type RestoreResult = { readonly ok: true } | { readonly ok: false; readonly reason: RestoreRejection };

/**
 * Restore from a picked file's text: validate (nothing changes on a rejection), snapshot, marker,
 * replace, clear. Rejects with a code when a write fails (the data is then as it was).
 */
export async function restoreJson(deps: RestoreDeps, text: string): Promise<RestoreResult> {
  const checked = validateBackup(text);
  if (!checked.ok) return { ok: false, reason: checked.reason };
  return restoreRows(deps, checked.rows);
}

/** Same, for rows that already passed `validateBackup` (the preview step validated them). */
export async function restoreRows(deps: RestoreDeps, rows: BackupRows): Promise<RestoreResult> {
  await writeUndoSnapshot(deps);
  await replaceWithMarker(deps, rows);
  return { ok: true };
}

// ------------------------------------------------------------------------------- undo (A39)

/** The undo snapshot still offered: at most 24 h old. An expired one is deleted here. */
export async function currentUndo(
  deps: Pick<RestoreDeps, 'undoFiles' | 'wallClock'>,
): Promise<UndoSnapshotFile | null> {
  const latest = await deps.undoFiles.latest();
  if (latest === null) return null;
  // A clock moved back gives a negative age, which counts as 0 (§2.5).
  const age = Math.max(0, deps.wallClock.now() - latest.createdAt);
  if (age > UNDO_TTL_MS) {
    await deps.undoFiles.clear();
    return null;
  }
  return latest;
}

export type UndoResult = { readonly ok: true } | { readonly ok: false; readonly reason: 'none' | RestoreRejection };

/**
 * Puts the data back as it was before the last destructive change. Needs the unlocked gate but no
 * step-up (A39 lists none): the caller checks the gate. The snapshot passes `validateBackup` like
 * any restore file, then goes through the same marker protocol, and is deleted once applied.
 * `ignoreExpiry` is for safe mode, which restores the pre-restore snapshot whatever its age.
 */
export async function undoLastChange(deps: RestoreDeps, options: { ignoreExpiry?: boolean } = {}): Promise<UndoResult> {
  const latest = options.ignoreExpiry ? await deps.undoFiles.latest() : await currentUndo(deps);
  if (latest === null) return { ok: false, reason: 'none' };
  const text = await deps.undoFiles.read(latest);
  const checked = validateBackup(text);
  if (!checked.ok) return { ok: false, reason: checked.reason };
  await replaceWithMarker(deps, checked.rows);
  await deps.undoFiles.clear();
  return { ok: true };
}

// ------------------------------------------------------------------------------- destructive actions

/** Reset a child's progress: games and attempts go; the profile and its cards stay (§8.2). */
export async function resetProgress(deps: RestoreDeps, profileId: number): Promise<void> {
  await writeUndoSnapshot(deps);
  await deps.repos.backup.resetProfile(profileId);
}

/** Delete a profile and, by cascade, its cards, games and attempts. */
export async function deleteProfile(deps: RestoreDeps, profileId: number): Promise<void> {
  await writeUndoSnapshot(deps);
  await deps.repos.profiles.remove(profileId);
}

/** Delete all data: every table and setting, then diagnostics.db. The undo file just written stays. */
export async function deleteAllData(deps: RestoreDeps): Promise<void> {
  await writeUndoSnapshot(deps);
  await deps.repos.backup.deleteAll();
  await deps.clearDiagnostics?.().catch(() => undefined);
}
