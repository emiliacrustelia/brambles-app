// Failing fixtures for the release verification gate (PLAN §14.3 "Release gate", i4-05). The good
// artifact passes; each case changes one thing a build could get wrong and must fail.
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { autolinkedNames, checkAutolinking, checkBundle, checkPodfileLock, isReleaseProfile, reactNativeConfigNames, scanBuffer, verifyAndroid, verifyIos } from './verify-release.mjs';

const HERMES = Buffer.from([0xc6, 0x1f, 0xbc, 0x03]);
const bytes = (s = '') => Buffer.concat([HERMES, Buffer.from(`\0${s}\0`, 'latin1')]);
const EAS_ID = '4d61785d-0e6b-444e-81cc-8b0381980285';

const androidManifest = ({ debuggable = false, perms = [], devPermissions = 'false', easBuildId = EAS_ID, pkg = 'com.example.mathfacts', extra = '', gitSha = '', updatesEnabled = 'false', versionCode = '3', versionName = '1.0.0' } = {}) => `
<manifest android:versionCode="${versionCode}" android:versionName="${versionName}" package="${pkg}">
  <uses-permission android:name="android.permission.VIBRATE"/>
  <uses-permission android:name="${pkg}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"/>
  ${perms.map((p) => `<uses-permission android:name="${p}"/>`).join('\n')}
  <application android:allowBackup="true" android:dataExtractionRules="@0x7f1" android:fullBackupContent="@0x7f2"${debuggable ? ' android:debuggable="true"' : ''}>
    <meta-data android:name="expo.modules.updates.ENABLED" android:value="${updatesEnabled}"/>
    ${devPermissions === null ? '' : `<meta-data android:name="mathfacts.devPermissions" android:value="v:${devPermissions}"/>`}
    <meta-data android:name="mathfacts.easBuildId" android:value="v:${easBuildId}"/>
    <meta-data android:name="mathfacts.gitSha" android:value="v:${gitSha}"/>
    <meta-data android:name="mathfacts.nativeDiagnostics" android:value="v:true"/>
    <activity android:name=".MainActivity" android:exported="true">
      <intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
    </activity>
    ${extra}
  </application>
</manifest>`;

const androidFiles = ({ dex = 'Lexpo/modules/devlauncher/DevLauncherPackage;', bundle = bytes('release'), native = true } = {}) => [
  ...(native ? [{ path: 'classes.dex', data: Buffer.from(dex, 'latin1') }, { path: 'lib/arm64-v8a/libhermesvm.so', data: Buffer.from('ELF', 'latin1') }] : []),
  { path: 'assets/index.android.bundle', data: bundle },
];
const appConfig = { version: '1.0.0', android: { package: 'com.example.mathfacts' }, ios: { bundleIdentifier: 'com.example.mathfacts' } };

const runAndroid = (over = {}) =>
  verifyAndroid({
    manifest: androidManifest(over.manifest),
    files: androidFiles(over.files),
    appConfig: 'appConfig' in over ? over.appConfig : appConfig,
    profile: 'profile' in over ? over.profile : 'production',
    expected: over.expected ?? { easBuildId: EAS_ID },
  });

const infoPlist = ({ extra = '', id = 'com.example.mathfacts', eas = EAS_ID, version = '1.0.0', build = '3', diag = true } = {}) => `<?xml version="1.0"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>${id}</string>
<key>CFBundleShortVersionString</key><string>${version}</string>
<key>CFBundleVersion</key><string>${build}</string>
<key>ITSAppUsesNonExemptEncryption</key><false/>
${diag ? '<key>MathFactsNativeDiagnostics</key><true/>' : ''}
<key>MathFactsEasBuildId</key><string>${eas}</string>
<key>MathFactsGitSha</key><string></string>
${extra}
</dict></plist>`;
const iosFiles = ({ bin = 'Mach-O', bundle = bytes('release'), extra = [] } = {}) => [
  { path: 'MathFacts', data: Buffer.from(bin, 'latin1') },
  { path: 'main.jsbundle', data: bundle },
  ...extra.map((path) => ({ path, data: Buffer.from('x') })),
];
const CLEAN_ENTITLEMENTS = '<plist version="1.0"><dict><key>get-task-allow</key><true/></dict></plist>';
const runIos = (over = {}) =>
  verifyIos({
    infoPlist: over.infoPlist ?? infoPlist(),
    entitlements: 'entitlements' in over ? over.entitlements : CLEAN_ENTITLEMENTS,
    files: iosFiles(over.files),
    hasProvision: over.hasProvision ?? false,
    appConfig: 'appConfig' in over ? over.appConfig : appConfig,
    profile: 'profile' in over ? over.profile : 'production',
    store: true,
    expected: over.expected ?? { easBuildId: EAS_ID },
  });

const failsWith = (result, re) => assert.ok(result.problems.some((p) => re.test(p)), `expected /${re}/ in:\n${result.problems.join('\n')}`);

describe('verify-release: Android', () => {
  it('passes a clean production APK and notes the empty git SHA', () => {
    const r = runAndroid();
    assert.deepEqual(r.problems, []);
    assert.ok(r.notes.some((n) => /git SHA marker is empty/.test(n)));
  });
  it('fails a debuggable build', () => failsWith(runAndroid({ manifest: { debuggable: true } }), /debuggable/));
  it('fails an extra permission', () => failsWith(runAndroid({ manifest: { perms: ['android.permission.INTERNET'] } }), /INTERNET/));
  it('fails a development-permission marker in a production build', () => failsWith(runAndroid({ manifest: { devPermissions: 'true' } }), /devPermissions/));
  it('fails an exported service', () => failsWith(runAndroid({ manifest: { extra: '<service android:name=".S" android:exported="true"/>' } }), /exported service/));
  it('fails a provenance mismatch: package differs from the app config', () => failsWith(runAndroid({ manifest: { pkg: 'com.evil.app' } }), /provenance: bundle ID/));
  it('fails a provenance mismatch: EAS build ID differs from the expected one', () => failsWith(runAndroid({ manifest: { easBuildId: 'other-build' } }), /EAS build ID marker/));
  it('fails an empty EAS build ID in a production build', () => failsWith(runAndroid({ manifest: { easBuildId: '' } }), /EAS build ID marker is empty/));
  it('fails a malformed git SHA marker', () => failsWith(runAndroid({ manifest: { gitSha: 'not-hex!' } }), /git SHA marker is not hex/));
  it('fails an analytics SDK string in the dex', () => failsWith(runAndroid({ files: { dex: 'Lcom/google/firebase/analytics/FirebaseAnalytics;' } }), /SDK string \(firebase\)/));
  it('fails a crash reporter string in the dex', () => failsWith(runAndroid({ files: { dex: 'Lio/sentry/Sentry;' } }), /SDK string \(sentry\)/));
  it('fails expo-updates classes in the dex', () => failsWith(runAndroid({ files: { dex: 'Lexpo/modules/updates/UpdatesController;' } }), /expo-updates/));
  it('fails a dev-client implementation class in a production build', () => failsWith(runAndroid({ files: { dex: 'Lexpo/modules/devlauncher/DevLauncherController;' } }), /dev-client/));
  it('accepts the empty release stubs of the dev packages', () => assert.deepEqual(runAndroid({ files: { dex: 'Lexpo/modules/devmenu/DevMenuPackage;expo.modules.updates.UpdatesPackage' } }).problems, []));
  it('fails when the E2E flag name is in the bundle', () => failsWith(runAndroid({ files: { bundle: bytes('process.env.EXPO_PUBLIC_E2E') } }), /development marker/));
  it('fails a plain-text (non-Hermes) bundle', () => failsWith(runAndroid({ files: { bundle: Buffer.from('var __DEV__=true;') } }), /not Hermes bytecode/));
  it('fails when the bundle is missing', () => assert.deepEqual(checkBundle(undefined), ['JS bundle not found in the artifact']));
});

describe('verify-release: iOS', () => {
  it('passes a clean store IPA', () => assert.deepEqual(runIos().problems, []));
  it('fails an embedded.mobileprovision in a store build', () => failsWith(runIos({ hasProvision: true }), /embedded\.mobileprovision/));
  it('fails a usage string', () => failsWith(runIos({ infoPlist: infoPlist({ extra: '<key>NSCameraUsageDescription</key><string>x</string>' }) }), /NSCameraUsageDescription/));
  it('fails background modes', () => failsWith(runIos({ infoPlist: infoPlist({ extra: '<key>UIBackgroundModes</key><array><string>audio</string></array>' }) }), /UIBackgroundModes/));
  it('fails CADisableMinimumFrameDuration', () => failsWith(runIos({ infoPlist: infoPlist({ extra: '<key>CADisableMinimumFrameDurationOnPhone</key><true/>' }) }), /CADisableMinimumFrameDuration/));
  it('fails file sharing', () => failsWith(runIos({ infoPlist: infoPlist({ extra: '<key>UIFileSharingEnabled</key><true/>' }) }), /UIFileSharingEnabled/));
  it('fails iCloud and push entitlements', () => {
    const ent = '<plist version="1.0"><dict><key>aps-environment</key><string>production</string><key>com.apple.developer.icloud-services</key><array/></dict></plist>';
    const r = runIos({ entitlements: ent });
    failsWith(r, /aps-environment/);
    failsWith(r, /icloud/);
  });
  it('fails a bundle ID mismatch', () => failsWith(runIos({ infoPlist: infoPlist({ id: 'com.evil.app' }) }), /provenance: bundle ID/));
  it('fails an empty EAS build ID', () => failsWith(runIos({ infoPlist: infoPlist({ eas: '' }) }), /EAS build ID marker is empty/));
  it('fails an analytics SDK string in the executable', () => failsWith(runIos({ files: { bin: 'FBSDKCoreKit' } }), /SDK string \(facebook-analytics\)/));
  // Regression: strings found in the real e2e simulator .app (EAS f7a292d7), all false positives.
  it('passes the interface-only strings of the real e2e simulator build', () => {
    const real = [
      'application:didRegisterForRemoteNotificationsWithDeviceToken:', 'UNUserNotificationCenter',
      'EXUpdatesExternalInterfaceDelegate', 'EXUpdatesDevLauncherInterface', 'EXUpdatesStateChangeListener',
      'EXUpdatesStateChangeSubscription', 'ExpoUpdatesManifest', 'EXManifestsExpoUpdatesManifest',
      '_TtC18EXUpdatesInterface25UpdatesControllerRegistry', 'PodsDummy_EXUpdatesInterface', 'isValidUpdatesConfiguration:',
      '_TtP18EXDevMenuInterface22DevMenuManagerProtocol_', 'DevMenuBridgeProtocol', 'DevMenuHostDelegate',
      'DevMenuUIResponderExtensionProtocol', 'PodsDummy_expo_dev_menu_interface', 'EXDevMenu_handleKeyCommand:',
    ].join('\0');
    assert.deepEqual(runIos({ files: { bin: real, extra: ['Frameworks/React.framework/React', 'Frameworks/EXUpdatesInterface.framework/EXUpdatesInterface'] } }).problems, []);
  });
  for (const marker of ['EXUpdatesAppController', 'EXUpdatesDatabase', '_TtC9EXUpdates12SomeThing', 'ExpoUpdatesModule', 'EXUpdates.bundle']) {
    it(`fails the expo-updates implementation marker ${marker}`, () => failsWith(runIos({ files: { bin: `x${marker}x` } }), /expo-updates/));
  }
  for (const path of ['EXUpdates.bundle/Info.plist', 'Frameworks/EXUpdates.framework/EXUpdates', 'Frameworks/ExpoUpdates.framework/ExpoUpdates']) {
    it(`fails the expo-updates file ${path}`, () => failsWith(runIos({ files: { extra: [path] } }), /expo-updates file/));
  }
  for (const marker of ['EXDevLauncherController', 'DevMenuViewController', 'EXDevMenuManager', '_TtC9EXDevMenu14DevMenuManager', 'expo_dev_menu_resources', 'expo_dev_launcher']) {
    it(`fails the dev-client implementation marker ${marker}`, () => failsWith(runIos({ files: { bin: `x${marker}x` } }), /dev-client/));
  }
  for (const path of ['Frameworks/EXDevMenu.framework/EXDevMenu', 'EXDevLauncher.bundle/Info.plist']) {
    it(`fails the dev-client file ${path}`, () => failsWith(runIos({ files: { extra: [path] } }), /dev-client module file/));
  }
  it('fails a development bundle', () => failsWith(runIos({ files: { bundle: bytes('var __DEV__ = true;') } }), /development marker/));
});

describe('verify-release: scanning and autolinking', () => {
  it('scanBuffer returns the first match per pattern', () => {
    assert.deepEqual(scanBuffer(Buffer.from('xx io/sentry/ yy'), ['io/sentry/', 'nothing']).map((h) => h.pattern), ['io/sentry/']);
  });
  const allow = { modules: { expo: 'x', 'expo-audio': 'x' }, localModules: { 'modules/diagnostics': 'x' } };
  it('maps local modules and accepts allowlisted ones', () => {
    const names = autolinkedNames({ modules: [{ packageName: 'expo', projects: [{ sourceDir: '/r/node_modules/expo/android' }] }, { packageName: 'diagnostics', projects: [{ sourceDir: '/r/modules/diagnostics/android' }] }] });
    assert.deepEqual(names, ['expo', 'modules/diagnostics']);
    assert.deepEqual(checkAutolinking(names, allow), []);
  });
  it('fails an unknown native module and a banned one', () => {
    const p = checkAutolinking(['expo', 'expo-updates', '@sentry/react-native', 'something-new'], allow);
    assert.equal(p.length, 3);
    assert.ok(p[0].includes('banned'));
  });
  it('fails expo-updates and an analytics pod in Podfile.lock', () => {
    const p = checkPodfileLock('PODS:\n  - EXUpdates (1.0.0):\n    - x\n  - Firebase/Core (10.0)\n  - EXUpdatesInterface (1.0)\n  - Expo (58.0.0)\n');
    assert.equal(p.length, 2, p.join('\n'));
  });
});

describe('verify-release: reviewer fixes (profile, entitlements, bundle SDKs, denylist, provenance)', () => {
  it('accepts only preview, production and e2e as a profile', () => {
    for (const p of ['preview', 'production', 'e2e']) assert.equal(isReleaseProfile(p), true);
    for (const p of [undefined, '', 'development', 'development-simulator', 'prod']) assert.equal(isReleaseProfile(p), false);
  });
  it('fails Android and iOS runs with a missing or development profile', () => {
    failsWith(runAndroid({ profile: undefined }), /--profile must be one of/);
    failsWith(runAndroid({ profile: 'development' }), /--profile must be one of/);
    failsWith(runIos({ profile: undefined }), /--profile must be one of/);
    failsWith(runIos({ profile: 'development' }), /--profile must be one of/);
  });
  it('fails an iOS release run whose entitlements were not read', () => failsWith(runIos({ entitlements: undefined }), /entitlements were not read/));
  it('fails a JS bundle that embeds an analytics SDK and host', () => {
    const b = bytes('posthog-react-native https://us.i.posthog.com/capture');
    failsWith(runAndroid({ files: { bundle: b } }), /SDK string \(analytics-hosts\)/);
    failsWith(runIos({ files: { bundle: b } }), /SDK string \(analytics-hosts\)/);
  });
  for (const host of ['api.mixpanel.com', 'o1.ingest.sentry.io', 'api2.amplitude.com', 'api.segment.io', 'app-measurement.com', 'x.firebaseio.com', 'www.google-analytics.com']) {
    it(`fails the host ${host} in a bundle`, () => failsWith(runAndroid({ files: { bundle: bytes(`https://${host}/x`) } }), /analytics-hosts/));
  }
  it('does not flag the bare words sentry or amplitude in a bundle', () => assert.deepEqual(runAndroid({ files: { bundle: bytes('amplitude sentry') } }).problems, []));
  for (const [label, dex, re] of [
    ['expo-notifications', 'Lexpo/modules/notifications/NotificationsModule;', /expo-notifications/],
    ['web browser', 'Lexpo/modules/webbrowser/WebBrowserModule;', /browser-webview/],
    ['custom tabs', 'Landroidx/browser/customtabs/CustomTabsIntent;', /browser-webview/],
    ['community webview', 'Lcom/reactnativecommunity/webview/RNCWebView;', /browser-webview/],
    ['insights', 'Lexpo/modules/insights/Insights;', /expo-insights/],
    ['instabug', 'Lcom/instabug/library/Instabug;', /instabug/],
    ['braze', 'Lcom/braze/Braze;', /braze/],
    ['install referrer', 'Lcom/android/installreferrer/api/InstallReferrerClient;', /install-referrer/],
  ]) {
    it(`fails ${label} in the dex`, () => failsWith(runAndroid({ files: { dex } }), re));
  }
  it('fails an iOS executable with ExpoNotifications and RNCWebView', () => {
    failsWith(runIos({ files: { bin: '_TtC17ExpoNotifications22NotificationsEmitter' } }), /expo-notifications/);
    failsWith(runIos({ files: { bin: 'RNCWebView' } }), /browser-webview/);
  });
  it('flags GoogleAppMeasurement and AppLovin pods', () => {
    const p = checkPodfileLock('PODS:\n  - GoogleAppMeasurement (10.0)\n  - AppLovinSDK (12.0)\n  - UnityAds (4.0)\n');
    assert.equal(p.length, 3, p.join('\n'));
  });
  it('anchors the Android stub exclusions exactly', () => {
    assert.deepEqual(runAndroid({ files: { dex: 'Lexpo/modules/devlauncher/DevLauncherPackage;Lexpo/modules/devmenu/DevMenuPackage;expo.modules.updates.UpdatesPackage\0' } }).problems, []);
    failsWith(runAndroid({ files: { dex: 'Lexpo/modules/devlauncher/DevLauncherPackageDelegate;' } }), /dev-client/);
    failsWith(runAndroid({ files: { dex: 'expo.modules.updates.UpdatesPackageImpl' } }), /expo-updates/);
    failsWith(runAndroid({ files: { dex: 'expo.modules.updates.ENABLEDX' } }), /expo-updates/);
    failsWith(runAndroid({ files: { dex: 'expo.modules.devlauncher.DevLauncherModule' } }), /dev-client/);
  });
  it('fails near-miss names that extend the allowed iOS interface names', () => {
    for (const name of ['EXUpdatesStateChangeEventImpl', 'ExpoUpdatesManifestLoader', 'EXDevMenuInterfaceImpl', 'EXUpdatesExternalInterfaceImpl', 'DevMenuManagerProtocolImpl', 'EXUpdatesInterfaceC', 'ExpoUpdatesManifestDB', 'EXDevMenuInterfaceUI', 'DevMenuManagerProtocolVM']) {
      failsWith(runIos({ files: { bin: name } }), /expo-updates|dev-client/);
    }
  });
  it('passes Swift-mangled suffixes of the allowed interface names', () => {
    const real = 'ExpoUpdatesManifestC\0ExpoUpdatesManifestCMa\0ExpoUpdatesManifestCfD\0EXUpdatesInterfaceMXM\0_TtC18EXUpdatesInterface25UpdatesControllerRegistry';
    assert.deepEqual(runIos({ files: { bin: real } }).problems, []);
  });
  it('catches expo_dev_launcher and expo-dev-menu framework paths', () => {
    failsWith(runIos({ files: { extra: ['Frameworks/expo_dev_launcher.framework/x'] } }), /dev-client module file/);
    failsWith(runIos({ files: { extra: ['expo-dev-menu.bundle/x'] } }), /dev-client module file/);
    assert.deepEqual(runIos({ files: { extra: ['Frameworks/expo_dev_menu_interface.framework/x'] } }).problems, []);
  });

  // Provenance and structure fixtures
  it('fails expo.modules.updates.ENABLED=true', () => failsWith(runAndroid({ manifest: { updatesEnabled: 'true' } }), /ENABLED is true/));
  it('fails a missing mathfacts.devPermissions marker', () => failsWith(runAndroid({ manifest: { devPermissions: null } }), /devPermissions marker is missing/));
  it('fails a missing MathFactsNativeDiagnostics marker', () => failsWith(runIos({ infoPlist: infoPlist({ diag: false }) }), /MathFactsNativeDiagnostics marker is missing/));
  it('fails an artifact with no dex or native files', () => failsWith(runAndroid({ files: { native: false } }), /no dex or native libraries/));
  it('fails a missing app.config', () => {
    failsWith(runAndroid({ appConfig: null }), /app\.config not found/);
    failsWith(runIos({ appConfig: null }), /app\.config not found/);
  });
  it('fails a version mismatch', () => {
    failsWith(runAndroid({ manifest: { versionName: '9.9.9' } }), /version 9\.9\.9 differs/);
    failsWith(runIos({ infoPlist: infoPlist({ version: '9.9.9' }) }), /version 9\.9\.9 differs/);
  });
  it('fails a non-positive build number', () => {
    failsWith(runAndroid({ manifest: { versionCode: '0' } }), /build number/);
    failsWith(runIos({ infoPlist: infoPlist({ build: '0' }) }), /build number/);
  });
  it('fails an --expect-bundle-id mismatch', () => {
    failsWith(runAndroid({ expected: { easBuildId: EAS_ID, bundleId: 'com.other.app' } }), /differs from expected com\.other\.app/);
    failsWith(runIos({ expected: { easBuildId: EAS_ID, bundleId: 'com.other.app' } }), /differs from expected com\.other\.app/);
  });
  it('fails an empty commit SHA marker when an expected SHA is given', () => {
    failsWith(runAndroid({ expected: { easBuildId: EAS_ID, gitSha: 'abcdef1' } }), /SHA marker is empty but abcdef1 was expected/);
  });
  for (const marker of ['$RefreshReg$', 'RefreshRuntime', 'expo-dev-launcher', 'expo-dev-menu', 'expo-dev-client', 'var __DEV__=true']) {
    it(`fails the bundle marker ${marker}`, () => failsWith(runAndroid({ files: { bundle: bytes(marker) } }), /development marker/));
  }
});

describe('verify-release: autolinking lists fail closed', () => {
  it('throws on an empty or malformed Expo list and on an empty react-native-config list', () => {
    assert.throws(() => autolinkedNames({}), /empty or malformed/);
    assert.throws(() => autolinkedNames({ modules: [] }), /empty or malformed/);
    assert.throws(() => reactNativeConfigNames({ dependencies: {} }), /empty or malformed/);
    assert.throws(() => reactNativeConfigNames(undefined), /empty or malformed/);
  });
  it('fails when expo is missing from the list', () => {
    const p = checkAutolinking(['react-native-svg'], { modules: { 'react-native-svg': 'x' }, localModules: {} });
    assert.ok(p.some((x) => /does not contain expo/.test(x)));
  });
  it('fails a React Native community module that is not on the allowlist', () => {
    const p = checkAutolinking(['expo', 'react-native-new-thing'], { modules: { expo: 'x' }, localModules: {} });
    assert.ok(p.some((x) => /react-native-new-thing/.test(x)));
  });
  it('reads names from react-native-config output', () => {
    assert.deepEqual(reactNativeConfigNames({ dependencies: { expo: {}, 'react-native-svg': {} } }), ['expo', 'react-native-svg']);
  });
});
