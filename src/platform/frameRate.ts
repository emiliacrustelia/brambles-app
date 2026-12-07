// Frame-rate request (PLAN §6.9, A32). The `modules/frame-rate` native module arrives in
// Increment 3 (inc3-05); until then the play layout calls this no-op adapter at the same points
// (request at the 3-2-1, release on pause and results). Changes here need `human-reviewed`.
import type { FrameRateAdapter } from './types';

export const frameRateAdapter: FrameRateAdapter = {
  requestPlayRate() {},
  release() {},
};
