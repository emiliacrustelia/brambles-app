// Reads the build and device facts the report and the self-check need (PLAN §6.13), then passes
// them through the scrubber's allowlist. Nothing here reads identifiers, locale or time zone.
import Constants from 'expo-constants';
import { requireOptionalNativeModule } from 'expo';
import { Dimensions, Platform } from 'react-native';
import type { Expected, JsFlags, Provenance } from './selfCheck';
import { scrubBuild, scrubDevice } from './scrubber';
import type { BuildInfo, DeviceInfo } from './schema';

let lastProvenance: Provenance | null = null;

/** Remembered from the native read so the report can carry git SHA and EAS build ID. */
export function setProvenance(p: Provenance | null): void {
  lastProvenance = p;
}

export function currentBuild(): BuildInfo {
  return scrubBuild({
    environment: typeof __DEV__ !== 'undefined' && __DEV__ ? 'development' : 'production',
    appVersion: Constants.expoConfig?.version ?? '0.0.0',
    buildNumber: lastProvenance?.buildNumber ?? Constants.nativeBuildVersion ?? null,
    gitSha: lastProvenance?.gitSha ?? null,
    easBuildId: lastProvenance?.easBuildId ?? null,
  });
}

export function currentDevice(): DeviceInfo {
  const { width, height } = Dimensions.get('window');
  const shortSide = Math.min(width, height);
  return scrubDevice({
    platform: Platform.OS,
    osVersion: Platform.Version,
    formFactor: Platform.OS === 'ios' || Platform.OS === 'android' ? (shortSide >= 600 ? 'tablet' : 'phone') : 'other',
    ramBytes: null, // No RAM source without a new dependency; the native module may supply it later.
  });
}

/**
 * `EXPO_PUBLIC_BUILD_PROFILE` is inlined at bundle time; eas.json sets it per profile (open item:
 * until it is set, the self-check stays silent). Preview and production are shipping builds.
 */
export function currentJsFlags(): JsFlags {
  const profile = process.env.EXPO_PUBLIC_BUILD_PROFILE;
  return {
    expectProduction: profile === 'preview' || profile === 'production',
    expectStoreBuild: profile === 'production',
    isDev: typeof __DEV__ !== 'undefined' && __DEV__ === true,
    e2eFlag: process.env.EXPO_PUBLIC_E2E === '1' || process.env.EXPO_PUBLIC_E2E === 'true',
    devClientPresent: requireOptionalNativeModule('ExpoDevLauncher') !== null || requireOptionalNativeModule('ExpoDevMenu') !== null,
    expoUpdatesPresent: requireOptionalNativeModule('ExpoUpdates') !== null,
  };
}

export function expectedProvenance(): Expected {
  const cfg = Constants.expoConfig;
  const bundleId = Platform.OS === 'android' ? cfg?.android?.package : cfg?.ios?.bundleIdentifier;
  return {
    bundleId: bundleId ?? null,
    buildNumber: Constants.nativeBuildVersion ?? null,
    gitSha: process.env.EXPO_PUBLIC_GIT_SHA ?? null,
    easBuildId: process.env.EXPO_PUBLIC_EAS_BUILD_ID ?? null,
  };
}
