// Startup dev-in-production self-check (PLAN §6.13 "Dev errors in production"). Pure detectors over
// injected inputs; the real inputs come from environment.ts. It stays silent unless the build is
// expected to be a shipping build (`expectProduction`), so development and E2E builds never
// record these on purpose.
import type { ErrorCode } from '@/errors/codes';
import type { NativeDiagnosticsSnapshot } from '@/platform/types';

export type Provenance = NativeDiagnosticsSnapshot['provenance'];

export interface Expected {
  readonly bundleId: string | null;
  readonly buildNumber: string | null;
  readonly gitSha: string | null;
  readonly easBuildId: string | null;
}

export interface JsFlags {
  /** True for a build that should be a shipping build (preview or production profile). */
  readonly expectProduction: boolean;
  /** True for a store build (production profile). Internal (ad hoc) preview IPAs always carry
   *  embedded.mobileprovision, so only store builds are checked for it (§6.13). */
  readonly expectStoreBuild: boolean;
  readonly isDev: boolean;
  readonly e2eFlag: boolean;
  readonly devClientPresent: boolean;
  readonly expoUpdatesPresent: boolean;
}

export interface Finding {
  readonly code: ErrorCode;
  readonly context?: Readonly<Record<string, string>>;
}

/** The checks that need no native read: `__DEV__`, the E2E flag, dev-client and expo-updates modules. */
export function detectJsFlags(f: JsFlags): Finding[] {
  if (!f.expectProduction) return [];
  const out: Finding[] = [];
  if (f.isDev) out.push({ code: 'DEV_FLAG_IN_PROD' });
  if (f.e2eFlag) out.push({ code: 'E2E_FLAG_IN_PROD' });
  if (f.devClientPresent) out.push({ code: 'DEV_CLIENT_IN_PROD' });
  if (f.expoUpdatesPresent) out.push({ code: 'EXPO_UPDATES_IN_PROD' });
  return out;
}

/** The checks over the native module's provenance: debuggable, embedded provision (store builds
 *  only), mismatches. */
export function detectProvenance(expectProduction: boolean, p: Provenance | null, expected: Expected, expectStoreBuild = false): Finding[] {
  if (!expectProduction || p === null) return [];
  const out: Finding[] = [];
  if (p.debuggable) out.push({ code: 'DEBUGGABLE_IN_PROD' });
  if (expectStoreBuild && p.embeddedProvision) out.push({ code: 'PROVENANCE_MISMATCH', context: { mismatch: 'embeddedProvision' } });
  const pairs: readonly (readonly ['bundleId' | 'buildNumber' | 'gitSha' | 'easBuildId', string | null, string | null])[] = [
    ['bundleId', p.bundleId, expected.bundleId],
    ['buildNumber', p.buildNumber, expected.buildNumber],
    ['gitSha', p.gitSha, expected.gitSha],
    ['easBuildId', p.easBuildId, expected.easBuildId],
  ];
  for (const [field, actual, want] of pairs) {
    if (actual !== null && want !== null && actual !== want) out.push({ code: 'PROVENANCE_MISMATCH', context: { mismatch: field } });
  }
  return out;
}

export function detectDevInProd(f: JsFlags, p: Provenance | null, expected: Expected): Finding[] {
  return [...detectJsFlags(f), ...detectProvenance(f.expectProduction, p, expected, f.expectStoreBuild)];
}
