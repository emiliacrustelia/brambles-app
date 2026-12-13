// The local-modules config plugin (plugins/withMathFactsNative.js): what it embeds per profile.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const { markers, androidMetaData, iosInfoPlist, applyInfoPlist } = require('../plugins/withMathFactsNative.js');

describe('withMathFactsNative', () => {
  it('turns diagnostics on and expects dev permissions in a local or development build', () => {
    assert.deepEqual(markers({}), { enabled: true, devPermissions: true, gitSha: '', easBuildId: '' });
    assert.equal(markers({ EAS_BUILD_PROFILE: 'development' }).devPermissions, true);
  });

  it('expects no dev permissions in preview and production', () => {
    assert.equal(markers({ EAS_BUILD_PROFILE: 'preview' }).devPermissions, false);
    assert.equal(markers({ EAS_BUILD_PROFILE: 'production' }).devPermissions, false);
  });

  it('can be switched off', () => {
    assert.equal(markers({ MATHFACTS_NATIVE_DIAGNOSTICS: '0' }).enabled, false);
  });

  it('embeds only well-formed provenance values', () => {
    const m = markers({ EAS_BUILD_GIT_COMMIT_HASH: 'abcdef1234567', EAS_BUILD_ID: 'bad id!' });
    assert.equal(m.gitSha, 'abcdef1234567');
    assert.equal(m.easBuildId, '');
  });

  it('prefixes Android meta-data so values are never parsed as numbers', () => {
    const md = androidMetaData({ enabled: true, devPermissions: false, gitSha: '1234567', easBuildId: '' });
    assert.deepEqual(md, {
      'mathfacts.nativeDiagnostics': 'v:true',
      'mathfacts.devPermissions': 'v:false',
      'mathfacts.gitSha': 'v:1234567',
      'mathfacts.easBuildId': 'v:',
    });
  });

  it('adds no Info.plist usage key, background mode or frame-duration key (A38)', () => {
    const keys = Object.keys(iosInfoPlist({ enabled: true, devPermissions: true, gitSha: '', easBuildId: '' }));
    assert.deepEqual(keys.sort(), ['MathFactsEasBuildId', 'MathFactsGitSha', 'MathFactsNativeDiagnostics']);
    for (const k of keys) assert.ok(!/UsageDescription$|^UIBackgroundModes$|^CADisableMinimumFrameDuration$/.test(k));
  });

  it('removes the high-refresh keys the Expo template adds (A32)', () => {
    const plist = { CADisableMinimumFrameDurationOnPhone: true, CADisableMinimumFrameDuration: true, CFBundleVersion: '1' };
    const out = applyInfoPlist(plist, { enabled: true, devPermissions: false, gitSha: '', easBuildId: '' });
    assert.equal('CADisableMinimumFrameDurationOnPhone' in out, false);
    assert.equal('CADisableMinimumFrameDuration' in out, false);
    assert.equal(out.CFBundleVersion, '1');
    assert.equal(out.MathFactsNativeDiagnostics, true);
  });
});
