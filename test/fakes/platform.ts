// Test fakes (not contracts): platform adapters that record every call (PLAN §6.9–§6.11, C8).
import type { HapticHint, SoundSet } from '@/theme/themes';
import type {
  AppStateAdapter,
  AppStateStatus,
  DiagnosticsReaderAdapter,
  DocumentPickerAdapter,
  FrameRateAdapter,
  HapticsAdapter,
  KeepAwakeAdapter,
  NativeDiagnosticsSnapshot,
  PickedDocument,
  PlatformAdapters,
  ReadPickedResult,
  ShareAdapter,
  SoundAdapter,
  SoundClip,
  UndoFilesAdapter,
  UndoSnapshotFile,
} from '@/platform/types';
import { AppError } from '@/errors/codes';
import { FakeClock, FakeWallClock } from './clock';

export class FakeAppState implements AppStateAdapter {
  private status: AppStateStatus = 'active';
  private listeners = new Set<(next: AppStateStatus) => void>();
  current(): AppStateStatus {
    return this.status;
  }
  subscribe(listener: (next: AppStateStatus) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  /** Test control: change state and notify listeners. */
  emit(next: AppStateStatus): void {
    this.status = next;
    for (const l of [...this.listeners]) l(next);
  }
  get listenerCount(): number {
    return this.listeners.size;
  }
}

export class FakeHaptics implements HapticsAdapter {
  readonly played: HapticHint[] = [];
  async play(hint: HapticHint): Promise<void> {
    this.played.push(hint);
  }
}

export class FakeKeepAwake implements KeepAwakeAdapter {
  readonly calls: ('activate' | 'deactivate')[] = [];
  active = false;
  async activate(): Promise<void> {
    this.calls.push('activate');
    this.active = true;
  }
  async deactivate(): Promise<void> {
    this.calls.push('deactivate');
    this.active = false;
  }
}

export class FakeFrameRate implements FrameRateAdapter {
  readonly calls: ('request' | 'release')[] = [];
  requestPlayRate(): void {
    this.calls.push('request');
  }
  release(): void {
    this.calls.push('release');
  }
}

export class FakeSound implements SoundAdapter {
  readonly preloaded: SoundSet[] = [];
  readonly played: { clip: SoundClip; volume: number }[] = [];
  unloads = 0;
  async preload(set: SoundSet): Promise<void> {
    this.preloaded.push(set);
  }
  play(clip: SoundClip, volume: number): void {
    this.played.push({ clip, volume });
  }
  async unload(): Promise<void> {
    this.unloads++;
  }
}

export class FakeShare implements ShareAdapter {
  available = true;
  readonly shared: { uri: string; mimeType: string; dialogTitle?: string }[] = [];
  async isAvailable(): Promise<boolean> {
    return this.available;
  }
  /**
   * Test control: runs while the sheet is "open", before `shareFile` settles. Android tests use it
   * to send AppState 'background' (the chooser is a separate activity); a throw rejects the share.
   */
  during: (() => void | Promise<void>) | null = null;
  async shareFile(uri: string, options: { mimeType: string; dialogTitle?: string }): Promise<void> {
    this.shared.push({ uri, ...options });
    await this.during?.();
  }

  /** The fake cache `exports/` folder: file URI → contents. */
  readonly files = new Map<string, string>();
  /** Test control: the next `writeExportFile` rejects with EXPORT_WRITE_FAILED. */
  failNextWrite = false;
  async writeExportFile(fileName: string, contents: string): Promise<string> {
    if (this.failNextWrite || fileName === '' || /[/\\]/.test(fileName)) {
      this.failNextWrite = false;
      throw new AppError('EXPORT_WRITE_FAILED');
    }
    const uri = `file:///cache/exports/${fileName}`;
    this.files.set(uri, contents);
    return uri;
  }
  /** C8 v5. Test control: source URI → contents of files outside the exports folder (e.g. the raw database). */
  readonly sources = new Map<string, string>();
  async copyExportFile(sourceUri: string, fileName: string): Promise<string> {
    const contents = this.sources.get(sourceUri);
    if (this.failNextWrite || contents === undefined || fileName === '' || /[/\\]/.test(fileName)) {
      this.failNextWrite = false;
      throw new AppError('EXPORT_WRITE_FAILED');
    }
    const uri = `file:///cache/exports/${fileName}`;
    this.files.set(uri, contents);
    return uri;
  }
  async deleteExportFile(uri: string): Promise<void> {
    this.files.delete(uri);
  }
  async sweepExports(): Promise<number> {
    const n = this.files.size;
    this.files.clear();
    return n;
  }
}

export class FakeDocumentPicker implements DocumentPickerAdapter {
  /** Queue of results; null = the parent cancelled. */
  readonly next: (PickedDocument | null)[] = [];
  picks = 0;
  /** C8 v5 test control: picked URI → file text. Its UTF-16 length stands in for the size when `size` is null. */
  readonly contents = new Map<string, string>();
  /** C8 v5: URIs read and discarded, in order. */
  readonly reads: string[] = [];
  readonly discarded: string[] = [];
  /** Test control: the next `readText` rejects with this code. */
  failNextRead: 'RESTORE_READ_FAILED' | 'PERM_URI_REVOKED' | null = null;
  /** Test control: runs while the picker is "open", before `pickJson` settles (see FakeShare.during). */
  during: (() => void | Promise<void>) | null = null;
  async pickJson(): Promise<PickedDocument | null> {
    this.picks++;
    await this.during?.();
    return this.next.length ? (this.next.shift() ?? null) : null;
  }
  async readText(doc: PickedDocument, maxBytes: number): Promise<ReadPickedResult> {
    if (this.failNextRead) {
      const code = this.failNextRead;
      this.failNextRead = null;
      throw new AppError(code);
    }
    const text = this.contents.get(doc.uri);
    if (text === undefined) throw new AppError('RESTORE_READ_FAILED');
    if ((doc.size ?? text.length) > maxBytes) return { ok: false, reason: 'RESTORE_TOO_LARGE' };
    this.reads.push(doc.uri);
    return { ok: true, text };
  }
  async discard(doc: PickedDocument): Promise<void> {
    this.discarded.push(doc.uri);
    this.contents.delete(doc.uri);
  }
}

/** C8 v5: the private `undo/` folder in memory; at most one snapshot, as the real adapter. */
export class FakeUndoFiles implements UndoFilesAdapter {
  /** file URI → contents. */
  readonly files = new Map<string, string>();
  /** Test control: the next `write` rejects with UNDO_WRITE_FAILED (the previous snapshot is kept). */
  failNextWrite = false;
  /** Test control: the next `read` rejects with UNDO_READ_FAILED. */
  failNextRead = false;
  static uriFor(createdAt: number): string {
    return `file:///documents/undo/undo-${createdAt}.json`;
  }
  async write(createdAt: number, contents: string): Promise<UndoSnapshotFile> {
    if (this.failNextWrite) {
      this.failNextWrite = false;
      throw new AppError('UNDO_WRITE_FAILED');
    }
    const uri = FakeUndoFiles.uriFor(createdAt);
    this.files.clear();
    this.files.set(uri, contents);
    return { uri, createdAt };
  }
  async latest(): Promise<UndoSnapshotFile | null> {
    let best: UndoSnapshotFile | null = null;
    for (const uri of this.files.keys()) {
      const m = /\/undo-(\d+)\.json$/.exec(uri);
      if (m && (best === null || Number(m[1]) > best.createdAt)) best = { uri, createdAt: Number(m[1]) };
    }
    return best;
  }
  async read(file: UndoSnapshotFile): Promise<string> {
    const text = this.files.get(file.uri);
    if (this.failNextRead || text === undefined) {
      this.failNextRead = false;
      throw new AppError('UNDO_READ_FAILED');
    }
    return text;
  }
  async clear(): Promise<void> {
    this.files.clear();
  }
}

export class FakeDiagnosticsReader implements DiagnosticsReaderAdapter {
  /** Test control: what the next reads resolve with, in order; empty → null (module absent). */
  readonly next: (NativeDiagnosticsSnapshot | null)[] = [];
  reads = 0;
  async readNextLaunch(): Promise<NativeDiagnosticsSnapshot | null> {
    this.reads++;
    return this.next.length ? (this.next.shift() ?? null) : null;
  }
}

export interface FakePlatform extends PlatformAdapters {
  readonly clock: FakeClock;
  readonly wallClock: FakeWallClock;
  readonly appState: FakeAppState;
  readonly haptics: FakeHaptics;
  readonly keepAwake: FakeKeepAwake;
  readonly frameRate: FakeFrameRate;
  readonly sound: FakeSound;
  readonly share: FakeShare;
  readonly documentPicker: FakeDocumentPicker;
  readonly diagnostics: FakeDiagnosticsReader;
  readonly undoFiles: FakeUndoFiles;
}

export function createFakePlatform(): FakePlatform {
  return {
    clock: new FakeClock(),
    wallClock: new FakeWallClock(),
    appState: new FakeAppState(),
    haptics: new FakeHaptics(),
    keepAwake: new FakeKeepAwake(),
    frameRate: new FakeFrameRate(),
    sound: new FakeSound(),
    share: new FakeShare(),
    documentPicker: new FakeDocumentPicker(),
    diagnostics: new FakeDiagnosticsReader(),
    undoFiles: new FakeUndoFiles(),
  };
}
