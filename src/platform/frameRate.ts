// Frame-rate request (PLAN §6.9, A32): the play screen requests 60 Hz at the 3-2-1 and releases it
// on pause and results. Backed by the Android-only `modules/frame-rate` native module; a no-op
// where the module is missing (iOS, web, tests). Never throws. Changes need `human-reviewed`.
import type { MathFactsFrameRateNative } from '../../modules/frame-rate';
import type { FrameRateAdapter } from './types';

export function createFrameRateAdapter(native: MathFactsFrameRateNative | null): FrameRateAdapter {
  const call = (fn: (n: MathFactsFrameRateNative) => Promise<void>) => {
    if (native === null) return;
    try {
      void fn(native).catch(() => undefined);
    } catch {
      // A refused request leaves the system's choice; play is unaffected.
    }
  };
  return {
    requestPlayRate() {
      call((n) => n.requestPlayRate());
    },
    release() {
      call((n) => n.release());
    },
  };
}

function loadNative(): MathFactsFrameRateNative | null {
  try {
    // Lazy, so tests and platforms without the module never touch native code at import.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { loadFrameRateNative } = require('../../modules/frame-rate') as typeof import('../../modules/frame-rate');
    return loadFrameRateNative();
  } catch {
    return null;
  }
}

export const frameRateAdapter: FrameRateAdapter = createFrameRateAdapter(loadNative());
