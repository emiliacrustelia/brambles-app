// Config plugin for the local native modules (PLAN §6.13, A32, A38). Runs at prebuild.
// - Turns the next-launch diagnostics reader on (off with MATHFACTS_NATIVE_DIAGNOSTICS=0).
// - Embeds build provenance for the self-check: the git SHA and EAS build ID from EAS Build's
//   built-in variables (EAS_BUILD_GIT_COMMIT_HASH, EAS_BUILD_ID; empty outside EAS). Open item
//   (§6.13): confirm on the first EAS build that both are set when prebuild runs.
// - Tells the Android reader whether development-only permissions are expected (A38).
// - Removes CADisableMinimumFrameDuration and the CADisableMinimumFrameDurationOnPhone key that
//   Expo's prebuild template adds, so iPhones keep their default frame-rate cap (A32).
// Adds no permission, no Info.plist usage key and no background mode. Changes need
// `human-reviewed`, and `npm run check:permissions` must stay green.
const { AndroidConfig, withAndroidManifest, withInfoPlist } = require('expo/config-plugins');

const SHA = /^[0-9a-f]{7,40}$/;
const BUILD_ID = /^[0-9A-Za-z-]{1,64}$/;

/** The values this plugin embeds, from the environment of the prebuild. */
function markers(env = process.env) {
  const profile = env.EAS_BUILD_PROFILE;
  const gitSha = (env.EAS_BUILD_GIT_COMMIT_HASH ?? '').trim();
  const easBuildId = (env.EAS_BUILD_ID ?? '').trim();
  return {
    enabled: env.MATHFACTS_NATIVE_DIAGNOSTICS !== '0',
    devPermissions: profile === undefined || profile === 'development' || profile === 'development-simulator',
    gitSha: SHA.test(gitSha) ? gitSha : '',
    easBuildId: BUILD_ID.test(easBuildId) ? easBuildId : '',
  };
}

/** Android meta-data values carry a "v:" prefix so the platform never parses them as numbers. */
function androidMetaData(m) {
  return {
    'mathfacts.nativeDiagnostics': `v:${m.enabled}`,
    'mathfacts.devPermissions': `v:${m.devPermissions}`,
    'mathfacts.gitSha': `v:${m.gitSha}`,
    'mathfacts.easBuildId': `v:${m.easBuildId}`,
  };
}

function iosInfoPlist(m) {
  return {
    MathFactsNativeDiagnostics: m.enabled,
    MathFactsGitSha: m.gitSha,
    MathFactsEasBuildId: m.easBuildId,
  };
}

/** Info.plist keys that opt in to high refresh rates (A32); never shipped. */
const HIGH_REFRESH_KEYS = ['CADisableMinimumFrameDuration', 'CADisableMinimumFrameDurationOnPhone'];

/** Applies this plugin's Info.plist changes to a plist object (mutates and returns it). */
function applyInfoPlist(plist, m) {
  for (const key of HIGH_REFRESH_KEYS) delete plist[key];
  return Object.assign(plist, iosInfoPlist(m));
}

function withMathFactsNative(config) {
  const m = markers();
  config = withInfoPlist(config, (c) => {
    applyInfoPlist(c.modResults, m);
    return c;
  });
  config = withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    for (const [name, value] of Object.entries(androidMetaData(m))) {
      AndroidConfig.Manifest.addMetaDataItemToMainApplication(app, name, value);
    }
    return c;
  });
  return config;
}

module.exports = withMathFactsNative;
module.exports.markers = markers;
module.exports.androidMetaData = androidMetaData;
module.exports.iosInfoPlist = iosInfoPlist;
module.exports.applyInfoPlist = applyInfoPlist;
