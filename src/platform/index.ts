// The real platform adapters the play loop uses (PLAN §6.4, §6.9–§6.11), as one object for
// dependency injection. Share arrives with the JSON export (Increment 2); the document picker with restore
// (Increment 4); the diagnostics reader and the frame-rate request use the local native modules
// in `modules/` (Increment 3, C8 v3, A32) and are no-ops where those are missing. Changes here need the `human-reviewed` label.
import { appStateAdapter } from './appState';
import { monotonicClock } from './clock';
import { diagnosticsReader } from './diagnostics';
import { frameRateAdapter } from './frameRate';
import { hapticsAdapter } from './haptics';
import { keepAwakeAdapter } from './keepAwake';
import { shareAdapter } from './share';
import { soundAdapter } from './sound';
import type { PlatformAdapters } from './types';
import { systemWallClock } from './wallClock';

export type PlayPlatform = Pick<
  PlatformAdapters,
  'clock' | 'wallClock' | 'appState' | 'haptics' | 'keepAwake' | 'frameRate' | 'sound' | 'share' | 'diagnostics'
>;

export const playPlatform: PlayPlatform = {
  clock: monotonicClock,
  wallClock: systemWallClock,
  appState: appStateAdapter,
  haptics: hapticsAdapter,
  keepAwake: keepAwakeAdapter,
  frameRate: frameRateAdapter,
  sound: soundAdapter,
  share: shareAdapter,
  diagnostics: diagnosticsReader,
};
