// JS handle for the local `MathFactsFrameRate` native module (Android only, A32). null on iOS,
// web and in tests, where the adapter is a no-op.
import { requireOptionalNativeModule } from 'expo';

export interface MathFactsFrameRateNative {
  requestPlayRate(): Promise<void>;
  release(): Promise<void>;
}

export function loadFrameRateNative(): MathFactsFrameRateNative | null {
  return requireOptionalNativeModule<MathFactsFrameRateNative>('MathFactsFrameRate');
}
