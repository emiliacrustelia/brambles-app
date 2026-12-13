// JS handle for the local `MathFactsDiagnostics` native module (PLAN §6.13). null when the module
// is not in the build (Expo Go, web, tests). The result is untrusted: src/platform/diagnostics.ts
// validates it before anything else sees it.
import { requireOptionalNativeModule } from 'expo';

export interface MathFactsDiagnosticsNative {
  readNextLaunch(): Promise<unknown>;
}

export function loadDiagnosticsNative(): MathFactsDiagnosticsNative | null {
  return requireOptionalNativeModule<MathFactsDiagnosticsNative>('MathFactsDiagnostics');
}
