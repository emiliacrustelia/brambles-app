// The real share adapter (PLAN §7.5, A43, C8 v2): export files live in `<cache>/exports/` only,
// never the documents directory; the caller deletes each one when the share sheet closes and the
// launch sweep deletes any that remain. Contents and file names are never logged (§6.13).
// Changes here need the `human-reviewed` label.
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { AppError, type ErrorCode } from '@/errors/codes';
import { log } from './log';
import type { ShareAdapter } from './types';

const EXPORT_DIR = 'exports';
// C9 v2 codes, logged as warnings: delete and sweep never throw (A43).
const DELETE_FAILED: ErrorCode = 'EXPORT_DELETE_FAILED';
const SWEEP_FAILED: ErrorCode = 'EXPORT_SWEEP_FAILED';
const PLAIN_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

function exportDir(): Directory {
  return new Directory(Paths.cache, EXPORT_DIR);
}

export const shareAdapter: ShareAdapter = {
  isAvailable: () => Sharing.isAvailableAsync().catch(() => false),

  async shareFile(uri, options) {
    await Sharing.shareAsync(uri, { mimeType: options.mimeType, dialogTitle: options.dialogTitle });
  },

  async writeExportFile(fileName, contents) {
    if (!PLAIN_NAME.test(fileName) || fileName.includes('..')) throw new AppError('EXPORT_WRITE_FAILED');
    let file: File | undefined;
    try {
      const dir = exportDir();
      dir.create({ idempotent: true, intermediates: true });
      file = new File(dir, fileName);
      file.create({ overwrite: true });
      await file.write(contents);
      return file.uri;
    } catch {
      // A43: never leave a partial copy of the child's data behind.
      try {
        if (file?.exists) file.delete();
      } catch {
        // The launch sweep removes it.
      }
      throw new AppError('EXPORT_WRITE_FAILED');
    }
  },

  async copyExportFile(sourceUri, fileName) {
    // C8 v5: the raw-database recovery export (§6.7, A43); the caller checkpoints the WAL first.
    if (!PLAIN_NAME.test(fileName) || fileName.includes('..')) throw new AppError('EXPORT_WRITE_FAILED');
    let target: File | undefined;
    try {
      const source = new File(sourceUri);
      if (!source.exists) throw new AppError('EXPORT_WRITE_FAILED');
      const dir = exportDir();
      dir.create({ idempotent: true, intermediates: true });
      target = new File(dir, fileName);
      await source.copy(target, { overwrite: true });
      return target.uri;
    } catch {
      try {
        if (target?.exists) target.delete();
      } catch {
        // The launch sweep removes it.
      }
      throw new AppError('EXPORT_WRITE_FAILED');
    }
  },

  async deleteExportFile(uri) {
    // Only ever deletes a plain file name directly inside <cache>/exports/; any other URI
    // (another folder, a sub-path, `..`) is ignored, so it can never reach `<cache>/undo/` (C8 v6).
    const prefix = `${exportDir().uri.replace(/\/+$/, '')}/`;
    if (!uri.startsWith(prefix)) return;
    const name = uri.slice(prefix.length);
    if (!PLAIN_NAME.test(name) || name.includes('..')) return;
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      log('warn', DELETE_FAILED);
    }
  },

  async sweepExports() {
    let removed = 0;
    try {
      const dir = exportDir();
      if (!dir.exists) return 0;
      for (const entry of dir.list()) {
        try {
          entry.delete();
          removed += 1;
        } catch {
          log('warn', SWEEP_FAILED);
        }
      }
    } catch {
      log('warn', SWEEP_FAILED);
    }
    return removed;
  },
};
