// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
//
// C8: platform adapter interfaces (PLAN §6.1, §6.4, §6.9–§6.11). Type-only. Implemented in
// src/platform/ over expo-haptics, expo-keep-awake, expo-audio, expo-sharing, expo-file-system,
// expo-document-picker, React Native AppState, the local frame-rate module (A32) and the local
// diagnostics module (§6.13, C8 v3); faked in test/fakes/platform.ts. Changes here need the
// `human-reviewed` label.
import type { Clock, WallClock } from '@/engine/ports';
import type { WarningReason } from '@/errors/codes';
import type { HapticHint, SoundSet } from '@/theme/themes';

export type { Clock, WallClock };

/** React Native AppState values. Anything but 'active' pauses a game (§2.5, §6.11). */
export type AppStateStatus = 'active' | 'background' | 'inactive' | 'unknown' | 'extension';

export interface AppStateAdapter {
  current(): AppStateStatus;
  /** Returns an unsubscribe function. */
  subscribe(listener: (next: AppStateStatus) => void): () => void;
}

/**
 * Haptics (§6.10, A18, A34): impactLight → impactAsync(Light), impactSoft → impactAsync(Soft),
 * selection → Light; 'none' plays nothing. Callers gate on the profile's `haptics_on` and play
 * only correct and time-up hints, never per key or for a wrong answer. Never throws.
 */
export interface HapticsAdapter {
  play(hint: HapticHint): Promise<void>;
}

/** expo-keep-awake (§2.5, §6.11): active during countdown and play only. */
export interface KeepAwakeAdapter {
  activate(): Promise<void>;
  deactivate(): Promise<void>;
}

/** Android 11+ 60 Hz request during play (A32, `modules/frame-rate`); a no-op on iOS. */
export interface FrameRateAdapter {
  requestPlayRate(): void;
  release(): void;
}

/** The three clips a theme sound set has (§6.10). */
export type SoundClip = 'key' | 'correct' | 'timeUp';

/**
 * expo-audio, ambient session (§6.10): preload only the active theme's set; volume is
 * `theme.feedback.sound.volume` × the profile's `sound_on`. Nothing plays for wrong answers or
 * NPC events. Never throws.
 *
 * C8 v3 (doc only): `preload` replaces the loaded set (the previous set is released) and is
 * idempotent for the set already loaded. The first call sets the ambient audio session (mixes
 * with other audio, silenced by the ring/silent switch, no background playback). `play` with no
 * set loaded, or with volume 0, is a no-op. `unload` releases the set; a later `preload` loads
 * again.
 */
export interface SoundAdapter {
  preload(set: SoundSet): Promise<void>;
  play(clip: SoundClip, volume: number): void;
  unload(): Promise<void>;
}

/** expo-sharing (§7.5, A43): hands a cache-directory file to the OS share sheet. */
export interface ShareAdapter {
  isAvailable(): Promise<boolean>;
  /** Resolves when the share sheet closes; the caller then deletes the file (A43). */
  shareFile(uri: string, options: { mimeType: string; dialogTitle?: string }): Promise<void>;
  /**
   * C8 v2: writes `contents` (UTF-8) to `<cache>/exports/<fileName>`, creating the folder, and
   * resolves with the file URI for `shareFile`. Never the documents directory (A43). `fileName`
   * is a plain name such as `mathfacts-attempts-2026-12-11.csv` (no path separators). Rejects
   * with `AppError('EXPORT_WRITE_FAILED')` only; the contents are never logged (§6.13).
   */
  writeExportFile(fileName: string, contents: string): Promise<string>;
  /**
   * C8 v2: deletes one export file after the share sheet closes (A43). Idempotent: a missing file
   * is fine. C8 v6 (doc only): only a plain file name directly inside `<cache>/exports/` is
   * deleted; any other URI (another folder, a sub-path, `..`) is ignored, so it never reaches
   * `<cache>/undo/`.
   */
  deleteExportFile(uri: string): Promise<void>;
  /** C8 v2: launch sweep (A43): deletes every file left in `<cache>/exports/`; resolves with the count. Never throws. */
  sweepExports(): Promise<number>;
  /**
   * C8 v5: copies an existing file (the raw database for the safe-mode recovery export, §6.7,
   * A43: the caller checkpoints the WAL first) to `<cache>/exports/<fileName>` and resolves with
   * the copy's URI for `shareFile`. `fileName` follows the `writeExportFile` rule. Rejects with
   * `AppError('EXPORT_WRITE_FAILED')` only (a partial copy is deleted); the source is never changed.
   */
  copyExportFile(sourceUri: string, fileName: string): Promise<string>;
}

/** A picked restore file (§7.5). Its name is never logged or stored (§6.13). */
export interface PickedDocument {
  readonly uri: string;
  /** Bytes, when the platform reports it (the 64 MB check runs before reading, A41). */
  readonly size: number | null;
}

/** C8 v5: `readText` result. Too large is an expected user-input failure (a warning reason, §6.13). */
export type ReadPickedResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly reason: Extract<WarningReason, 'RESTORE_TOO_LARGE'> };

/**
 * expo-document-picker for Restore (§7.5, A41). C8 v5 pins the reading side so the 64 MB check
 * runs before a byte is read (§7.5 check 1).
 */
export interface DocumentPickerAdapter {
  /**
   * One file, JSON type, copied into the app's cache so the URI stays readable (Android URI
   * grants can lapse). null when the parent cancels. Never logs the name or URI (§6.13).
   */
  pickJson(): Promise<PickedDocument | null>;
  /**
   * C8 v5: the size check, then the read. Uses `doc.size`, or the file's size on disk when that
   * is null; above `maxBytes` resolves `{ ok: false, reason: 'RESTORE_TOO_LARGE' }` without
   * reading. Otherwise reads the whole file as UTF-8 text (no parsing). Rejects with
   * `AppError('RESTORE_READ_FAILED')`, or `AppError('PERM_URI_REVOKED')` when the grant lapsed.
   */
  readText(doc: PickedDocument, maxBytes: number): Promise<ReadPickedResult>;
  /** C8 v5: deletes the app's cached copy of a picked file (after reading, or on cancel). Idempotent; never throws. */
  discard(doc: PickedDocument): Promise<void>;
}

/** C8 v5: the undo snapshot on disk (A39, §7.5). `createdAt` is the wall-clock ms in its file name. */
export interface UndoSnapshotFile {
  readonly uri: string;
  readonly createdAt: number;
}

/**
 * C8 v5: undo snapshots (A39, A41, §7.5): `undo/undo-<createdAt>.json`, never where OS backups
 * include it (C8 v6, doc only; the snapshot is a plaintext copy of every child's data):
 * - iOS: `<cache>/undo/` (Library/Caches: never in iCloud or device backups). iOS may purge it
 *   under storage pressure, so the snapshot can disappear; `latest` is then null and Undo is not
 *   offered (the step-up and the 3 s hold still guard every destructive action).
 * - Android: `<documents>/undo/`, outside the SQLite folder, so the A44 backup rules (which
 *   include only `files/SQLite/`) leave it out.
 * No other adapter deletes or writes in this folder. At most one snapshot exists. Contents are a
 * v1 JSON backup and are never logged; nor are URIs (§6.13). The 24-hour expiry is the caller's
 * rule (it compares `createdAt` with the WallClock and calls `clear`); the adapter keeps no clock.
 */
export interface UndoFilesAdapter {
  /**
   * Writes the new snapshot (UTF-8), then deletes every other file in `undo/` (the next
   * snapshot replaces the last). Rejects with `AppError('UNDO_WRITE_FAILED')` only; on failure
   * the partial file is deleted and the previous snapshot is kept, and the caller must not go
   * on with the destructive action.
   */
  write(createdAt: number, contents: string): Promise<UndoSnapshotFile>;
  /** The newest `undo-<digits>.json`, or null when there is none. Other names are ignored. Never throws (null on failure). */
  latest(): Promise<UndoSnapshotFile | null>;
  /** Reads a snapshot from this platform's `undo/` as UTF-8 text. Rejects with `AppError('UNDO_READ_FAILED')` only, also for a URI outside that folder. */
  read(file: UndoSnapshotFile): Promise<string>;
  /** Deletes every file in `undo/` (expiry, after an undo). Idempotent; never throws (logs `UNDO_DELETE_FAILED`). */
  clear(): Promise<void>;
}

/** C8 v3: raw next-launch data from `modules/diagnostics` (§6.13). Untrusted: never stored as is,
 *  only through the i3-04 scrubber. Read after the first render, behind a build-time flag. */
export interface NativeExitRecord {
  readonly source: 'metricKit' | 'exitInfo';
  /** A JSON string already reduced by the native module (C8 v4, doc only): no call stacks,
   *  trace text, descriptions, process names, timestamps, or device or OS fields cross the bridge.
   *  iOS (`metricKit`): one record per MXDiagnosticPayload, an object keyed by diagnostic kind
   *  (`crashDiagnostics`, `hangDiagnostics`, `cpuExceptionDiagnostics`,
   *  `diskWriteExceptionDiagnostics`, `appLaunchDiagnostics`), present only when non-empty, each an
   *  array of empty objects whose length is the count (at most 50), e.g.
   *  `{"crashDiagnostics":[{},{}]}`. At most 20 records are queued between reads.
   *  Android (`exitInfo`, API 30+): at most one record per read, an array of the exits since the
   *  last read (at most 16), each `{"reason": <ApplicationExitInfo.REASON_* int>}`, e.g.
   *  `[{"reason":4}]`.
   *  Still untrusted: `src/diagnostics/nativeParsers.ts` maps it to C9 codes, drops anything else
   *  and counts malformed input. */
  readonly raw: string;
}
export interface NativeDiagnosticsSnapshot {
  readonly records: readonly NativeExitRecord[];
  /** False when the clean-exit marker shows the previous run did not end cleanly; null on first launch. */
  readonly previousExitClean: boolean | null;
  /** Permission names or Info.plist keys outside the A38 allowlist embedded at build time. */
  readonly permissionDrift: readonly string[];
  readonly provenance: { readonly bundleId: string; readonly gitSha: string | null; readonly buildNumber: string;
    readonly easBuildId: string | null; readonly debuggable: boolean; readonly embeddedProvision: boolean };
}
export interface DiagnosticsReaderAdapter {
  /** null when the flag is off or the module is missing (Expo Go, tests). Never throws. Each record is returned once. */
  readNextLaunch(): Promise<NativeDiagnosticsSnapshot | null>;
}

/**
 * Every adapter, as one object for dependency injection.
 *
 * C8 v5 (E2E time scale, i4-03, §14.3): in a build with `EXPO_PUBLIC_E2E=1` (the `e2e` EAS
 * profile) and only there, the real `clock` and `wallClock` both run 10 times faster: each
 * returns `anchor + (raw() - anchor) × 10`, with its anchor taken once when the module loads, so
 * both stay non-decreasing whenever the raw source is and the pause cap (wall clock) keeps its
 * ratio to game time (monotonic clock). The scale lives in `src/platform/clock.ts` and
 * `src/platform/wallClock.ts` only: the engine, stores, features and fakes never read the flag or
 * know the scale. In every other build the scale is exactly 1 (`performance.now()` and
 * `Date.now()` unchanged), and a release check proves production builds lack the flag. Stamps
 * persisted in one e2e run may lie ahead of the next run's clock; callers already treat a
 * negative delta as 0 (§2.5, A39).
 */
export interface PlatformAdapters {
  readonly clock: Clock;
  readonly wallClock: WallClock;
  readonly appState: AppStateAdapter;
  readonly haptics: HapticsAdapter;
  readonly keepAwake: KeepAwakeAdapter;
  readonly frameRate: FrameRateAdapter;
  readonly sound: SoundAdapter;
  readonly share: ShareAdapter;
  readonly documentPicker: DocumentPickerAdapter;
  /** C8 v3. */
  readonly diagnostics: DiagnosticsReaderAdapter;
  /** C8 v5. */
  readonly undoFiles: UndoFilesAdapter;
}
