// JSON export (PLAN §7.5, A21, A43): snapshot, write to the cache directory, open the share
// sheet, delete the file when the sheet closes (also when sharing fails). Errors carry codes only.
import type { WallClock } from '@/engine/ports';
import { AppError, isAppError } from '@/errors/codes';
import type { ShareAdapter } from '@/platform/types';
import type { Repos } from '../types';
import { takeSnapshot } from './snapshot';

export const BACKUP_MIME_TYPE = 'application/json';

/** `mathfacts-backup-YYYY-MM-DD.json` (UTC date). */
export function backupFileName(epochMs: number): string {
  return `mathfacts-backup-${new Date(epochMs).toISOString().slice(0, 10)}.json`;
}

export interface ExportJsonDeps {
  readonly repos: Pick<Repos, 'backup'>;
  readonly share: ShareAdapter;
  readonly wallClock: WallClock;
  readonly appVersion: string;
  readonly dialogTitle?: string;
}

/**
 * Resolves when the share sheet has closed and the file is deleted. Rejects with a code only:
 * `DB_WRITE_FAILED` (read), `EXPORT_WRITE_FAILED` (write, or no sharing available) or the
 * adapter's own code. The cache file is deleted in every case.
 */
export async function exportJson(deps: ExportJsonDeps): Promise<void> {
  const now = deps.wallClock.now();
  const snapshot = await takeSnapshot(deps.repos, now, deps.appVersion);
  const uri = await deps.share.writeExportFile(backupFileName(now), JSON.stringify(snapshot));
  try {
    if (!(await deps.share.isAvailable())) throw new AppError('EXPORT_WRITE_FAILED');
    await deps.share.shareFile(uri, { mimeType: BACKUP_MIME_TYPE, dialogTitle: deps.dialogTitle });
  } catch (e) {
    throw isAppError(e) ? e : new AppError('EXPORT_WRITE_FAILED');
  } finally {
    await deps.share.deleteExportFile(uri).catch(() => undefined);
  }
}
