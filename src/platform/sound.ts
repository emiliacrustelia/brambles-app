// Sound (PLAN §6.10, A18, S20): expo-audio behind the C8 SoundAdapter. Only the active theme's
// set is loaded (key, correct, time-up). The audio session is ambient: it mixes with other audio,
// is silenced by the iOS silent switch and Android ring mode, and never plays in the background.
// The adapter never throws; a clip that fails to load is logged by code (ASSET_LOAD_FAILED) and
// that clip stays silent. Callers decide *when* (correct, time-up and, if the theme says so, key,
// gated by the profile's `sound_on`); this adapter just plays what it is told.
// Changes here need the `human-reviewed` label.
import type { SoundSet } from '@/theme/themes';
import { log } from './log';
import type { SoundAdapter, SoundClip } from './types';

/** The slice of an expo-audio player the adapter uses. */
export interface ClipPlayer {
  volume: number;
  seekTo(seconds: number): Promise<void>;
  play(): void;
  remove(): void;
}

export interface AudioPort {
  setAudioMode(): Promise<void>;
  createPlayer(source: number): ClipPlayer;
}

type ClipSources = Readonly<Record<SoundClip, number>>;

export const SOUND_SOURCES: Readonly<Record<SoundSet, ClipSources>> = {
  pencil: {
    key: require('../../assets/sounds/pencil/key.wav'),
    correct: require('../../assets/sounds/pencil/correct.wav'),
    timeUp: require('../../assets/sounds/pencil/timeup.wav'),
  },
  stone: {
    key: require('../../assets/sounds/stone/key.wav'),
    correct: require('../../assets/sounds/stone/correct.wav'),
    timeUp: require('../../assets/sounds/stone/timeup.wav'),
  },
  chime: {
    key: require('../../assets/sounds/chime/key.wav'),
    correct: require('../../assets/sounds/chime/correct.wav'),
    timeUp: require('../../assets/sounds/chime/timeup.wav'),
  },
  pop: {
    key: require('../../assets/sounds/pop/key.wav'),
    correct: require('../../assets/sounds/pop/correct.wav'),
    timeUp: require('../../assets/sounds/pop/timeup.wav'),
  },
};

const CLIPS: readonly SoundClip[] = ['key', 'correct', 'timeUp'];

// expo-audio is loaded on first use, so the native module is only touched once a child with
// sound on starts a game (and test suites that never play sound need no native mock).
// eslint-disable-next-line @typescript-eslint/no-require-imports -- deliberate lazy load
const audio = (): typeof import('expo-audio') => require('expo-audio');

export const expoAudioPort: AudioPort = {
  setAudioMode: () =>
    audio().setAudioModeAsync({
      playsInSilentMode: false,
      interruptionMode: 'mixWithOthers',
      allowsRecording: false,
      shouldPlayInBackground: false,
    }),
  createPlayer: (source) => audio().createAudioPlayer(source, { updateInterval: 1000 }),
};

export function createSoundAdapter(
  port: AudioPort,
  sources: Readonly<Record<SoundSet, ClipSources>> = SOUND_SOURCES,
): SoundAdapter {
  let sessionReady = false;
  let loaded: SoundSet | null = null;
  let players: Partial<Record<SoundClip, ClipPlayer>> = {};
  // Bumped by every preload/unload, so a slow earlier call cannot overwrite a later one.
  let generation = 0;

  const release = () => {
    for (const p of Object.values(players)) {
      try {
        p.remove();
      } catch {
        // Already released.
      }
    }
    players = {};
    loaded = null;
  };

  return {
    async preload(set) {
      if (loaded === set) return;
      const mine = ++generation;
      release();
      try {
        if (!sessionReady) {
          await port.setAudioMode();
          sessionReady = true;
        }
        if (mine !== generation) return;
        const next: Partial<Record<SoundClip, ClipPlayer>> = {};
        let complete = true;
        for (const clip of CLIPS) {
          try {
            next[clip] = port.createPlayer(sources[set][clip]);
          } catch {
            complete = false;
            log('warn', 'ASSET_LOAD_FAILED');
          }
        }
        players = next;
        // A partly loaded set plays what it has but is retried by the next preload.
        loaded = complete ? set : null;
      } catch {
        log('warn', 'ASSET_LOAD_FAILED');
      }
    },

    play(clip, volume) {
      const player = players[clip];
      if (!player || !(volume > 0)) return;
      try {
        player.volume = Math.min(1, volume);
        void player.seekTo(0).catch(() => undefined);
        player.play();
      } catch {
        // A player that has gone away: stay silent.
      }
    },

    async unload() {
      generation++;
      release();
    },
  };
}

export const soundAdapter: SoundAdapter = createSoundAdapter(expoAudioPort);
