// The real platform adapters the play loop uses (PLAN §6.4, §6.9–§6.11), as one object for
// dependency injection. Share arrives with the JSON export (Increment 2); the document picker with restore
// (Increment 4). Changes here need the `human-reviewed` label.
import { appStateAdapter } from './appState';
import { monotonicClock } from './clock';
import { frameRateAdapter } from './frameRate';
import { hapticsAdapter } from './haptics';
import { keepAwakeAdapter } from './keepAwake';
import { shareAdapter } from './share';
import { silentSoundAdapter } from './sound';
import type { PlatformAdapters } from './types';
import { systemWallClock } from './wallClock';

export type PlayPlatform = Pick<
  PlatformAdapters,
  'clock' | 'wallClock' | 'appState' | 'haptics' | 'keepAwake' | 'frameRate' | 'sound' | 'share'
>;

export const playPlatform: PlayPlatform = {
  clock: monotonicClock,
  wallClock: systemWallClock,
  appState: appStateAdapter,
  haptics: hapticsAdapter,
  keepAwake: keepAwakeAdapter,
  frameRate: frameRateAdapter,
  sound: silentSoundAdapter,
  share: shareAdapter,
};
