// The real undo-snapshot adapter (PLAN §7.5, A39, A41, C8 v6). Undo snapshots are a plaintext copy
// of every child's data, so they must never be written where OS backups include them (§7.5):
// - iOS: `<cache>/undo/undo-<ms>.json`. Library/Caches is never included in iCloud or device
//   backups (the Documents directory is, and expo-file-system 58 cannot exclude a file). iOS may
//   purge Caches under storage pressure; the snapshot then disappears and Undo is not offered,
//   which is safe because the step-up and the 3 s hold still guard every destructive action.
// - Android: `<documents>/undo/undo-<ms>.json`, a sibling of (not inside) the `SQLite/` folder, so
//   the A44 backup rules, which include only `files/SQLite/`, leave it out.
// Nothing else deletes `<cache>/undo/`: the export sweep and deletes touch only `<cache>/exports/`
// and the diagnostics clear only empties `diagnostics.db`. At most one file exists. The 24-hour
// expiry is the caller's rule. Contents, names and URIs are never logged (§6.13). Developer
// decision 2026-12-12. Changes here need the `human-reviewed` label.
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { AppError } from '@/errors/codes';
import { log } from './log';
import type { UndoFilesAdapter, UndoSnapshotFile } from './types';

const UNDO_DIR = 'undo';
const NAME = /^undo-(\d{1,16})\.json$/;

/** The OS whose base directory is used; injectable so tests cover both platforms. */
export type UndoFilesOs = 'ios' | 'android';

/** iOS: Library/Caches (never backed up). Android: the documents directory (outside A44's `SQLite/`). */
export function undoBaseDirectory(os: UndoFilesOs): Directory {
  return os === 'ios' ? Paths.cache : Paths.document;
}

function listSnapshots(dir: Directory): { file: File; createdAt: number }[] {
  const found: { file: File; createdAt: number }[] = [];
  for (const entry of dir.list()) {
    if (!(entry instanceof File)) continue;
    const m = NAME.exec(entry.name);
    if (m) found.push({ file: entry, createdAt: Number(m[1]) });
  }
  return found;
}

function deleteQuietly(file: File): boolean {
  try {
    if (file.exists) file.delete();
    return true;
  } catch {
    return false;
  }
}

export function createUndoFilesAdapter(os: UndoFilesOs): UndoFilesAdapter {
  const undoDir = (): Directory => new Directory(undoBaseDirectory(os), UNDO_DIR);
  return {
    async write(createdAt, contents) {
      if (!Number.isSafeInteger(createdAt) || createdAt < 0) throw new AppError('UNDO_WRITE_FAILED');
      let file: File | undefined;
      try {
        const dir = undoDir();
        dir.create({ idempotent: true, intermediates: true });
        file = new File(dir, `undo-${createdAt}.json`);
        file.create({ overwrite: true });
        await file.write(contents);
        // Only now that the new snapshot is complete is the previous one deleted.
        for (const other of listSnapshots(dir)) if (other.file.uri !== file.uri) deleteQuietly(other.file);
        return { uri: file.uri, createdAt };
      } catch {
        // The previous snapshot is kept; a partial new file is removed.
        if (file) deleteQuietly(file);
        throw new AppError('UNDO_WRITE_FAILED');
      }
    },

    async latest() {
      try {
        const dir = undoDir();
        if (!dir.exists) return null;
        let best: { file: File; createdAt: number } | null = null;
        for (const s of listSnapshots(dir)) if (best === null || s.createdAt > best.createdAt) best = s;
        return best ? { uri: best.file.uri, createdAt: best.createdAt } : null;
      } catch {
        return null;
      }
    },

    async read(snapshot: UndoSnapshotFile) {
      try {
        // Only ever reads inside this platform's undo/ folder and only a snapshot name.
        const prefix = `${undoDir().uri.replace(/\/+$/, '')}/`;
        if (!snapshot.uri.startsWith(prefix) || !NAME.test(snapshot.uri.slice(prefix.length))) {
          throw new AppError('UNDO_READ_FAILED');
        }
        return await new File(snapshot.uri).text();
      } catch {
        throw new AppError('UNDO_READ_FAILED');
      }
    },

    async clear() {
      try {
        const dir = undoDir();
        if (!dir.exists) return;
        for (const entry of dir.list()) {
          try {
            entry.delete();
          } catch {
            log('warn', 'UNDO_DELETE_FAILED');
          }
        }
      } catch {
        log('warn', 'UNDO_DELETE_FAILED');
      }
    },
  };
}

export const undoFilesAdapter: UndoFilesAdapter = createUndoFilesAdapter(Platform.OS === 'ios' ? 'ios' : 'android');
