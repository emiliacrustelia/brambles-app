// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
//
// C8: platform adapter interfaces (PLAN §6.1, §6.4, §6.9–§6.11). Type-only. Implemented in
// src/platform/ over expo-haptics, expo-keep-awake, expo-audio, expo-sharing,
// expo-document-picker, React Native AppState, the local frame-rate module (A32) and the local
// diagnostics module (§6.13, C8 v3); faked in test/fakes/platform.ts. Changes here need the
// `human-reviewed` label.
import type { Clock, WallClock } from '@/engine/ports';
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
  /** C8 v2: deletes one export file after the share sheet closes (A43). Idempotent: a missing file is fine. */
  deleteExportFile(uri: string): Promise<void>;
  /** C8 v2: launch sweep (A43): deletes every file left in `<cache>/exports/`; resolves with the count. Never throws. */
  sweepExports(): Promise<number>;
}

/** A picked restore file (§7.5). Its name is never logged or stored (§6.13). */
export interface PickedDocument {
  readonly uri: string;
  /** Bytes, when the platform reports it (the 64 MB check runs before reading, A41). */
  readonly size: number | null;
}

/** expo-document-picker for Restore (§7.5). null when the parent cancels. */
export interface DocumentPickerAdapter {
  pickJson(): Promise<PickedDocument | null>;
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

/** Every adapter, as one object for dependency injection. */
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
}
