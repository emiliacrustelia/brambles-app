// Fixture tests for the permission allowlist (PLAN §14.3 "Security", A38). The base fixtures
// are the real production prebuild output and real library manifests from 2026-12-06; each
// failing case adds one thing a dependency or plugin could sneak in.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { checkAndroid, checkIos, DEV_LAUNCHER_STRIP_PHASE, xmltreeToXml, checkAndroidBackup, checkBackupRulesXml } from './check-permissions.mjs';

const F = join(import.meta.dirname, '__fixtures__', 'permissions');
const read = (f) => readFileSync(join(F, f), 'utf8');

const manifest = read('AndroidManifest.production.xml');
const libraryManifests = ['expo-haptics', 'expo-file-system', 'expo-audio'].map((name) => ({
  name,
  xml: read(`lib-${name}.xml`),
}));
const infoPlist = read('Info.production.plist');
const entitlements = read('production.entitlements');
const xcodeProject = `/* fixture */ name = "${DEV_LAUNCHER_STRIP_PHASE}";`;

const addPermission = (xml, perm, extra = '') =>
  xml.replace('<application', `<uses-permission android:name="${perm}"${extra}/>\n  <application`);
const addPlistKey = (xml, keyAndValue) => xml.replace('<dict>', `<dict>\n    ${keyAndValue}`);

describe('check-permissions: Android', () => {
  it('passes the real production prebuild with library manifests', () => {
    assert.deepEqual(checkAndroid({ manifest, libraryManifests, profile: 'production' }), []);
  });

  for (const [label, perm] of [
    ['RECORD_AUDIO', 'android.permission.RECORD_AUDIO'],
    ['FOREGROUND_SERVICE_MEDIA_PLAYBACK', 'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK'],
    ['POST_NOTIFICATIONS', 'android.permission.POST_NOTIFICATIONS'],
  ]) {
    it(`fails when the manifest adds ${label}`, () => {
      const problems = checkAndroid({ manifest: addPermission(manifest, perm), libraryManifests, profile: 'production' });
      assert.ok(problems.some((p) => p.includes(perm)), problems.join('\n'));
    });
  }

  it('fails when INTERNET is requested in a non-development profile', () => {
    const noBlock = manifest.replace(/<uses-permission android:name="android\.permission\.INTERNET" tools:node="remove"\/>/, '');
    for (const profile of ['preview', 'production']) {
      const problems = checkAndroid({ manifest: noBlock, libraryManifests, profile });
      assert.ok(problems.some((p) => p.includes('android.permission.INTERNET')), `${profile}: ${problems.join('\n')}`);
    }
  });

  it('allows INTERNET in the development profile', () => {
    const dev = addPermission(manifest.replace(/<uses-permission android:name="android\.permission\.INTERNET" tools:node="remove"\/>/, ''), 'android.permission.INTERNET');
    assert.deepEqual(checkAndroid({ manifest: dev, libraryManifests, profile: 'development' }), []);
  });

  it('fails when a new library manifest requests a permission that is not blocked', () => {
    const lib = { name: 'evil', xml: '<manifest><uses-permission android:name="android.permission.CAMERA"/></manifest>' };
    const problems = checkAndroid({ manifest, libraryManifests: [...libraryManifests, lib], profile: 'production' });
    assert.ok(problems.some((p) => p.includes('CAMERA')), problems.join('\n'));
  });

  it('fails when AD_ID is not blocked', () => {
    const noAdIdBlock = manifest.replace(/<uses-permission android:name="com\.google\.android\.gms\.permission\.AD_ID" tools:node="remove"\/>/, '');
    const problems = checkAndroid({ manifest: noAdIdBlock, libraryManifests, profile: 'production' });
    assert.ok(problems.some((p) => p.includes('AD_ID')), problems.join('\n'));
  });

  it('fails on debuggable, cleartext and extra exported components', () => {
    const bad = manifest
      .replace('<application', '<application android:debuggable="true" android:usesCleartextTraffic="true"')
      .replace('</application>', '<service android:name=".Leak" android:exported="true"/>\n</application>');
    const problems = checkAndroid({ manifest: bad, libraryManifests, profile: 'production' });
    assert.ok(problems.some((p) => p.includes('debuggable')));
    assert.ok(problems.some((p) => p.includes('usesCleartextTraffic')));
    assert.ok(problems.some((p) => p.includes('.Leak')));
  });

  it('fails on an exported FileProvider', () => {
    const bad = manifest.replace(
      '</application>',
      '<provider android:name="androidx.core.content.FileProvider" android:authorities="x" android:exported="true"/>\n</application>',
    );
    const problems = checkAndroid({ manifest: bad, libraryManifests, profile: 'production' });
    assert.ok(problems.some((p) => p.includes('FileProvider')), problems.join('\n'));
  });

  it('fails on an exp+ development scheme outside development', () => {
    const bad = manifest.replace('</intent-filter>', '<data android:scheme="exp+mathfacts"/></intent-filter>');
    const problems = checkAndroid({ manifest: bad, libraryManifests, profile: 'production' });
    assert.ok(problems.some((p) => p.includes('exp+mathfacts')), problems.join('\n'));
  });
});

describe('check-permissions: iOS', () => {
  it('passes the real production prebuild', () => {
    assert.deepEqual(checkIos({ infoPlist, entitlements, profile: 'production', xcodeProject }), []);
  });

  it('fails on the dev launcher keys when the release strip phase is missing', () => {
    const problems = checkIos({ infoPlist, entitlements, profile: 'production', xcodeProject: '' });
    assert.ok(problems.some((p) => p.includes('NSLocalNetworkUsageDescription')), problems.join('\n'));
    assert.ok(problems.some((p) => p.includes('NSBonjourServices')), problems.join('\n'));
  });

  for (const [label, kv] of [
    ['NSMicrophoneUsageDescription', '<key>NSMicrophoneUsageDescription</key><string>x</string>'],
    ['UIBackgroundModes', '<key>UIBackgroundModes</key><array><string>audio</string></array>'],
    ['CADisableMinimumFrameDuration', '<key>CADisableMinimumFrameDuration</key><true/>'],
    ['CADisableMinimumFrameDurationOnPhone', '<key>CADisableMinimumFrameDurationOnPhone</key><true/>'],
    ['UIFileSharingEnabled', '<key>UIFileSharingEnabled</key><true/>'],
    ['LSSupportsOpeningDocumentsInPlace', '<key>LSSupportsOpeningDocumentsInPlace</key><true/>'],
  ]) {
    it(`fails when Info.plist adds ${label}`, () => {
      const problems = checkIos({ infoPlist: addPlistKey(infoPlist, kv), entitlements, profile: 'production', xcodeProject });
      assert.ok(problems.some((p) => p.includes(label)), problems.join('\n'));
    });
  }

  it('fails when arbitrary loads are allowed', () => {
    const bad = infoPlist.replace(
      /<key>NSAllowsArbitraryLoads<\/key>\s*<false\/>/,
      '<key>NSAllowsArbitraryLoads</key><true/>',
    );
    assert.notEqual(bad, infoPlist, 'fixture should contain NSAllowsArbitraryLoads=false');
    const problems = checkIos({ infoPlist: bad, entitlements, profile: 'production', xcodeProject });
    assert.ok(problems.some((p) => p.includes('NSAllowsArbitraryLoads')), problems.join('\n'));
  });

  it('fails on iCloud, app groups, push and associated-domains entitlements', () => {
    const bad = entitlements.replace(
      '<dict/>',
      `<dict>
        <key>aps-environment</key><string>production</string>
        <key>com.apple.security.application-groups</key><array><string>group.x</string></array>
        <key>com.apple.developer.icloud-container-identifiers</key><array/>
        <key>com.apple.developer.associated-domains</key><array/>
      </dict>`,
    );
    const problems = checkIos({ infoPlist, entitlements: bad, profile: 'production', xcodeProject });
    assert.equal(problems.filter((p) => p.startsWith('entitlement')).length, 4, problems.join('\n'));
  });
});

// Built-APK mode (step 07): the merged manifest as aapt2 prints it. The development fixture is the
// real `aapt2 dump xmltree` output of the 2026-12-07 development build (b681df5f).
describe('check-permissions: built APK (aapt2 merged manifest)', () => {
  const devTree = read('apk-development.xmltree.txt');
  const devXml = xmltreeToXml(devTree);

  it('reads permissions, booleans and nested intent filters from aapt2 output', () => {
    assert.match(devXml, /<uses-permission android:name="android.permission.VIBRATE">/);
    assert.match(devXml, /<application [^>]*android:debuggable="true"/);
    assert.match(devXml, /android:name="android.intent.category.LAUNCHER"/);
    assert.equal(xmltreeToXml('  E: application (line=1)\n    A: http://schemas.android.com/apk/res/android:debuggable(0x0101000f)=(type 0x12)0xffffffff\n'),
      '<application android:debuggable="true">\n</application>');
    assert.equal(xmltreeToXml('  E: application (line=1)\n    A: http://schemas.android.com/apk/res/android:debuggable(0x0101000f)=(type 0x12)0x0\n'),
      '<application android:debuggable="false">\n</application>');
  });

  it('fails the development APK as a preview build: network permissions, debuggable, cleartext, dev scheme', () => {
    const problems = checkAndroid({ manifest: devXml, profile: 'preview', merged: true });
    for (const needle of ['android.permission.INTERNET', 'android.permission.WAKE_LOCK', 'android.permission.CHANGE_WIFI_MULTICAST_STATE', 'debuggable', 'usesCleartextTraffic', 'exp+mathfacts']) {
      assert.ok(problems.some((p) => p.includes(needle)), `${needle} not reported:\n${problems.join('\n')}`);
    }
  });

  it('in merged mode AD_ID must be absent, not marked for removal', () => {
    const minimal = '<manifest>\n<uses-permission android:name="android.permission.VIBRATE">\n</uses-permission>\n<application>\n</application>\n</manifest>';
    assert.deepEqual(checkAndroid({ manifest: minimal, profile: 'production', merged: true }), []);
    const withAdId = minimal.replace('<application>', '<uses-permission android:name="com.google.android.gms.permission.AD_ID">\n</uses-permission>\n<application>');
    const problems = checkAndroid({ manifest: withAdId, profile: 'production', merged: true });
    assert.ok(problems.some((p) => p.includes('AD_ID')), problems.join('\n'));
  });
});

describe('check-permissions: exported components guarded by DUMP', () => {
  const app = (component) =>
    `<manifest>\n<uses-permission android:name="android.permission.VIBRATE">\n</uses-permission>\n<application>\n${component}\n</application>\n</manifest>`;
  it('allows an exported receiver guarded by android.permission.DUMP (AndroidX ProfileInstallReceiver)', () => {
    const xml = app('<receiver android:name="androidx.profileinstaller.ProfileInstallReceiver" android:permission="android.permission.DUMP" android:exported="true">\n</receiver>');
    assert.deepEqual(checkAndroid({ manifest: xml, profile: 'preview', merged: true }), []);
  });
  it('still fails an exported receiver with any other or no guarding permission', () => {
    for (const guard of ['', ' android:permission="android.permission.BIND_JOB_SERVICE"']) {
      const xml = app(`<receiver android:name="x.Receiver"${guard} android:exported="true">\n</receiver>`);
      const problems = checkAndroid({ manifest: xml, profile: 'preview', merged: true });
      assert.ok(problems.some((p) => p.includes('x.Receiver')), problems.join('\n'));
    }
  });
});

describe('check-permissions: Android backup rules (A44)', () => {
  const rules = { 'data_extraction_rules.xml': read('data_extraction_rules.xml'), 'backup_rules.xml': read('backup_rules.xml') };
  const appWith = (attrsText) => `<manifest>\n<application${attrsText}>\n</application>\n</manifest>`;
  const backupAttrs = ' android:allowBackup="true" android:dataExtractionRules="@xml/data_extraction_rules" android:fullBackupContent="@xml/backup_rules"';

  it('passes the real production prebuild and its two rule files', () => {
    assert.deepEqual(checkAndroidBackup({ manifest, rules }), []);
  });

  it('passes a merged APK manifest whose rule references are resource ids', () => {
    const apk = appWith(' android:allowBackup="true" android:dataExtractionRules="@0x7f150001" android:fullBackupContent="@0x7f150000"');
    assert.deepEqual(checkAndroidBackup({ manifest: apk }), []);
  });

  it('fails when allowBackup is false or missing, or a rule reference is missing', () => {
    for (const [label, a, needle] of [
      ['allowBackup false', backupAttrs.replace('"true"', '"false"'), 'allowBackup'],
      ['allowBackup missing', backupAttrs.replace(' android:allowBackup="true"', ''), 'allowBackup'],
      ['dataExtractionRules missing', backupAttrs.replace(' android:dataExtractionRules="@xml/data_extraction_rules"', ''), 'dataExtractionRules'],
      ['fullBackupContent missing', backupAttrs.replace(' android:fullBackupContent="@xml/backup_rules"', ''), 'fullBackupContent'],
    ]) {
      const problems = checkAndroidBackup({ manifest: appWith(a) });
      assert.ok(problems.some((p) => p.includes(needle)), `${label}: ${problems.join('\n')}`);
    }
  });

  it('fails when a rule file is missing next to the manifest', () => {
    const problems = checkAndroidBackup({ manifest: appWith(backupAttrs), rules: { ...rules, 'backup_rules.xml': undefined } });
    assert.ok(problems.some((p) => p.includes('backup_rules.xml not found')), problems.join('\n'));
  });

  it('fails rules that would back up more than the SQLite folder, or without encryption', () => {
    const dx = rules['data_extraction_rules.xml'];
    const full = rules['backup_rules.xml'];
    for (const [label, file, xml, needle] of [
      ['no cloud-backup section', 'data_extraction_rules.xml', dx.replace(/<cloud-backup[\s\S]*?<\/cloud-backup>/, ''), '<cloud-backup> is missing'],
      ['no device-transfer section', 'data_extraction_rules.xml', dx.replace(/<device-transfer[\s\S]*?<\/device-transfer>/, ''), '<device-transfer> is missing'],
      ['empty cloud-backup', 'data_extraction_rules.xml', dx.replace(/(<cloud-backup[^>]*>)[\s\S]*?(<\/cloud-backup>)/, '$1$2'), 'has no <include>'],
      ['whole files domain', 'data_extraction_rules.xml', dx.replace('path="SQLite/" requireFlags', 'path="." requireFlags'), 'only file:SQLite/'],
      ['database domain', 'backup_rules.xml', full.replace('domain="file"', 'domain="database"'), 'only file:SQLite/'],
      ['cloud without encryption', 'data_extraction_rules.xml', dx.replace(' requireFlags="clientSideEncryption"', ''), 'clientSideEncryption'],
      ['pre-12 without encryption', 'backup_rules.xml', full.replace(' requireFlags="clientSideEncryption"', ''), 'clientSideEncryption'],
      ['extra cache include', 'backup_rules.xml', full.replace('</full-backup-content>', '  <include domain="file" path="diagnostics/" requireFlags="clientSideEncryption" />\n</full-backup-content>'), 'diagnostics/'],
    ]) {
      const problems = checkBackupRulesXml(file, xml);
      assert.ok(problems.some((p) => p.includes(needle)), `${label}: ${problems.join('\n')}`);
    }
  });

  it('allows excludes, which only narrow the backup', () => {
    const full = rules['backup_rules.xml'].replace('</full-backup-content>', '  <exclude domain="file" path="SQLite/tmp/" />\n</full-backup-content>');
    assert.deepEqual(checkBackupRulesXml('backup_rules.xml', full), []);
  });
});
