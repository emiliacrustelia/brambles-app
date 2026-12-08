// expo-keep-awake behind the C8 KeepAwakeAdapter (PLAN §2.5, §6.11): the play screen activates it
// for the 3-2-1 and play, and releases it on pause, results and leaving play. One app tag, so a
// repeated activate or deactivate is harmless. Never throws. Changes here need `human-reviewed`.
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import type { KeepAwakeAdapter } from './types';

const TAG = 'play';

export const keepAwakeAdapter: KeepAwakeAdapter = {
  async activate() {
    try {
      await activateKeepAwakeAsync(TAG);
    } catch {
      // Keep-awake is a comfort, not a requirement: play continues without it.
    }
  },
  async deactivate() {
    try {
      await deactivateKeepAwake(TAG);
    } catch {
      // Nothing was active.
    }
  },
};
