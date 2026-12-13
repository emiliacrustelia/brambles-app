// The real document-picker adapter for Restore (PLAN §7.5, A41, C8 v5). One JSON file, copied into
// the cache so the URI stays readable; the size check runs before a byte is read. File names and
// URIs are never logged or kept (§6.13). Changes here need the `human-reviewed` label.
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { AppError } from '@/errors/codes';
import type { DocumentPickerAdapter, PickedDocument } from './types';

export const documentPickerAdapter: DocumentPickerAdapter = {
  async pickJson() {
    const result = await DocumentPicker.getDocumentAsync({
      // Some providers label a .json file text/plain or octet-stream; the validator is the real check.
      type: ['application/json', 'text/plain', 'application/octet-stream'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled || result.assets.length === 0) return null;
    const asset = result.assets[0];
    return { uri: asset.uri, size: typeof asset.size === 'number' ? asset.size : null };
  },

  async readText(doc: PickedDocument, maxBytes: number) {
    try {
      const file = new File(doc.uri);
      const size = doc.size ?? (file.exists ? file.size : null);
      if (size === null) throw new AppError('RESTORE_READ_FAILED');
      if (size > maxBytes) return { ok: false, reason: 'RESTORE_TOO_LARGE' };
      // A grant that lapsed (Android) shows as a missing or unreadable file.
      if (!file.exists) throw new AppError('PERM_URI_REVOKED');
      return { ok: true, text: await file.text() };
    } catch (e) {
      if (e instanceof AppError) throw e;
      throw new AppError('RESTORE_READ_FAILED');
    }
  },

  async discard(doc: PickedDocument) {
    try {
      const file = new File(doc.uri);
      if (file.exists) file.delete();
    } catch {
      // The cache is the system's to clear; nothing to report.
    }
  },
};
