// Safe-mode actions (PLAN §6.7, §8.2 Startup, A41, A43). They work with or without repositories: a
// migration failure leaves only the raw file, an interrupted restore leaves a working database.
// Every action ends with the caller starting up again. Errors are codes only.
import { undoLastChange, type RestoreDeps } from '@/db/backup/restoreJson';
import { AppError, isAppError } from '@/errors/codes';
import type { WallClock } from '@/engine/ports';
import type { ShareAdapter, UndoFilesAdapter } from '@/platform/types';
import type { OpenDatabase, Recovery } from './startup';


export interface SafeModeDeps {
  readonly recovery: Recovery;
  readonly share: ShareAdapter;
  readonly undoFiles: UndoFilesAdapter;
  readonly wallClock: WallClock;
  readonly appVersion: string;
  readonly openDatabase: OpenDatabase;
  /** Empties diagnostics.db (§6.13). Never throws. */
  readonly clearDiagnostics: () => Promise<void>;
}

export function rawExportName(epochMs: number): string {
  return `mathfacts-database-${new Date(epochMs).toISOString().slice(0, 10)}.db`;
}

/** Is there a saved copy (the undo or pre-restore snapshot) to put back? */
export async function hasSavedCopy(deps: Pick<SafeModeDeps, 'undoFiles'>): Promise<boolean> {
  return (await deps.undoFiles.latest()) !== null;
}

/**
 * The raw-database recovery export (A43): a WAL checkpoint first, then a copy of the file to the
 * cache, then the share sheet, then the copy is deleted. A busy checkpoint means the file is not
 * yet consistent, so nothing is copied.
 */
export async function exportRawDatabase(deps: SafeModeDeps): Promise<'shared' | 'busy'> {
  const raw = deps.recovery.raw;
  if (!raw || raw.fileUri === null) throw new AppError('EXPORT_WRITE_FAILED');
  if (!(await raw.checkpoint())) return 'busy';
  const uri = await deps.share.copyExportFile(raw.fileUri, rawExportName(deps.wallClock.now()));
  try {
    if (!(await deps.share.isAvailable())) throw new AppError('EXPORT_WRITE_FAILED');
    await deps.share.shareFile(uri, { mimeType: 'application/octet-stream' });
  } catch (e) {
    throw isAppError(e) ? e : new AppError('EXPORT_WRITE_FAILED');
  } finally {
    await deps.share.deleteExportFile(uri).catch(() => undefined);
  }
  return 'shared';
}

/**
 * Puts the saved copy back, whatever its age. With working repositories the data is replaced in
 * place; with a failed migration the database file is deleted and recreated first, because the
 * old file's schema cannot be used. Rejects with a code; false when no usable copy exists.
 */
export async function restoreSavedCopy(deps: SafeModeDeps): Promise<boolean> {
  const restoreDeps = (repos: NonNullable<Recovery['repos']>): RestoreDeps => ({
    repos,
    undoFiles: deps.undoFiles,
    wallClock: deps.wallClock,
    appVersion: deps.appVersion,
  });
  if (deps.recovery.repos) {
    const r = await undoLastChange(restoreDeps(deps.recovery.repos), { ignoreExpiry: true });
    return r.ok;
  }
  const raw = deps.recovery.raw;
  if (!raw || (await deps.undoFiles.latest()) === null) return false;
  await raw.deleteFile();
  const reopened = await deps.openDatabase();
  if (!reopened.ok) throw new AppError(reopened.code);
  const r = await undoLastChange(restoreDeps(reopened.repos), { ignoreExpiry: true });
  return r.ok;
}

/** Delete all data: empties every table (or deletes the file), and diagnostics.db. The saved copy stays. */
export async function deleteEverything(deps: SafeModeDeps): Promise<void> {
  if (deps.recovery.repos) await deps.recovery.repos.backup.deleteAll();
  else if (deps.recovery.raw) await deps.recovery.raw.deleteFile();
  else throw new AppError('DB_WRITE_FAILED');
  await deps.clearDiagnostics().catch(() => undefined);
}
