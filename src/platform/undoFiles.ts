// The real undo-snapshot adapter (PLAN §7.5, A39, A41, C8 v5): `<documents>/undo/undo-<ms>.json`,
// a sibling of (not inside) the `SQLite/` folder, so the A44 backup rules, which include only the
// SQLite folder, leave it out. At most one file exists. The 24-hour expiry is the caller's rule.
// Contents, names and URIs are never logged (§6.13). Changes here need the `human-reviewed` label.
import { Directory, File, Paths } from 'expo-file-system';
import { AppError } from '@/errors/codes';
import { log } from './log';
import type { UndoFilesAdapter, UndoSnapshotFile } from './types';

const UNDO_DIR = 'undo';
const NAME = /^undo-(\d{1,16})\.json$/;

function undoDir(): Directory {
  return new Directory(Paths.document, UNDO_DIR);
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

export const undoFilesAdapter: UndoFilesAdapter = {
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
      // Only ever reads inside <documents>/undo/ and only a snapshot name.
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
