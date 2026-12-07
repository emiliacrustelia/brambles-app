// Test fakes (not contracts): platform adapters that record every call (PLAN §6.9–§6.11, C8).
import type { HapticHint, SoundSet } from '@/theme/themes';
import type {
  AppStateAdapter,
  AppStateStatus,
  DocumentPickerAdapter,
  FrameRateAdapter,
  HapticsAdapter,
  KeepAwakeAdapter,
  PickedDocument,
  PlatformAdapters,
  ShareAdapter,
  SoundAdapter,
  SoundClip,
} from '@/platform/types';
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
  async shareFile(uri: string, options: { mimeType: string; dialogTitle?: string }): Promise<void> {
    this.shared.push({ uri, ...options });
  }
}

export class FakeDocumentPicker implements DocumentPickerAdapter {
  /** Queue of results; null = the parent cancelled. */
  readonly next: (PickedDocument | null)[] = [];
  picks = 0;
  async pickJson(): Promise<PickedDocument | null> {
    this.picks++;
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
  };
}
