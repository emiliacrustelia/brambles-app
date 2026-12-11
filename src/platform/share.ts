// The real share adapter (PLAN §7.5, A43, C8 v2): export files live in `<cache>/exports/` only,
// never the documents directory; the caller deletes each one when the share sheet closes and the
// launch sweep deletes any that remain. Contents and file names are never logged (§6.13).
// Changes here need the `human-reviewed` label.
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { AppError } from '@/errors/codes';
import { log } from './log';
import type { ShareAdapter } from './types';

const EXPORT_DIR = 'exports';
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
    try {
      const dir = exportDir();
      dir.create({ idempotent: true, intermediates: true });
      const file = new File(dir, fileName);
      file.create({ overwrite: true });
      await file.write(contents);
      return file.uri;
    } catch {
      throw new AppError('EXPORT_WRITE_FAILED');
    }
  },

  async deleteExportFile(uri) {
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      log('warn', 'EXPORT_DELETE_FAILED');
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
          log('warn', 'EXPORT_SWEEP_FAILED');
        }
      }
    } catch {
      log('warn', 'EXPORT_SWEEP_FAILED');
    }
    return removed;
  },
};
