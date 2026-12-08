// The real platform adapters the play loop uses (PLAN §6.4, §6.9–§6.11), as one object for
// dependency injection. Share and the document picker arrive with export and restore (Increment 2
// and 4). Changes here need the `human-reviewed` label.
import { appStateAdapter } from './appState';
import { monotonicClock } from './clock';
import { frameRateAdapter } from './frameRate';
import { hapticsAdapter } from './haptics';
import { keepAwakeAdapter } from './keepAwake';
import { silentSoundAdapter } from './sound';
import type { PlatformAdapters } from './types';
import { systemWallClock } from './wallClock';

export type PlayPlatform = Pick<
  PlatformAdapters,
  'clock' | 'wallClock' | 'appState' | 'haptics' | 'keepAwake' | 'frameRate' | 'sound'
>;

export const playPlatform: PlayPlatform = {
  clock: monotonicClock,
  wallClock: systemWallClock,
  appState: appStateAdapter,
  haptics: hapticsAdapter,
  keepAwake: keepAwakeAdapter,
  frameRate: frameRateAdapter,
  sound: silentSoundAdapter,
};
