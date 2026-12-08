// Sound (PLAN §6.10). The theme sound sets arrive in Increment 3 (inc3-02); until then this
// adapter is silent. `sound_on` defaults off (S20), so nothing changes for a child.
// Changes here need the `human-reviewed` label.
import type { SoundAdapter } from './types';

export const silentSoundAdapter: SoundAdapter = {
  async preload() {},
  play() {},
  async unload() {},
};
