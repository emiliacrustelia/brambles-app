// App config (PLAN §6.12; A17, A38, A44). Native permission changes need human review
// and must keep `npm run check:permissions` green.
import type { ExpoConfig } from 'expo/config';

const profile = process.env.EAS_BUILD_PROFILE;
// Local `expo start` / `expo prebuild` without a profile counts as development, so Metro
// can reach the device. Every other EAS profile (preview, production) gets the shipping config.
const DEV_PROFILES = ['development', 'development-simulator'];
const isDev = profile === undefined || DEV_PROFILES.includes(profile);

// Placeholder identifiers until the client settles app name and account (PLAN §16.2 Q9).
// Changing them later means a new app on the stores, so decide before the first store build.
const APP_ID = 'com.example.mathfacts';

// Network permissions: development builds need them for Metro; every other profile blocks them.
const networkPermissions = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.ACCESS_WIFI_STATE',
];
// React Native's development overlay; the Expo prebuild template adds it.
const devOverlayPermissions = ['android.permission.SYSTEM_ALERT_WINDOW'];
// Added by a library manifest at Gradle merge time, so only the built APK shows it (step 07,
// preview build a6cdc456): WAKE_LOCK, most likely from AndroidX Media3 via expo-audio. The app
// keeps the screen on with expo-keep-awake (a window flag, no permission). Blocked outside
// development; the sound step in Increment 3 (i3-02) re-checks playback without it.
const mergedLibraryPermissions = ['android.permission.WAKE_LOCK'];
// Requested by installed modules' own manifests but not needed by this app (found by the
// permission check on the first prebuild, 2026-12-06):
// - expo-file-system: legacy external storage (the app uses only its sandbox and the system
//   document picker);
// - expo-audio: MODIFY_AUDIO_SETTINGS (playback only; the sound step in Increment 3 confirms
//   playback works without it).
const unusedModulePermissions = [
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.MODIFY_AUDIO_SETTINGS',
];

const config: ExpoConfig = {
  name: 'Math Facts',
  slug: 'mathfacts',
  // EAS project owner: the Expo organisation (step 01, 2026-12-07).
  owner: 'emilia.inmotion',
  // Public EAS project identifier (not a secret): links builds to @emilia.inmotion/mathfacts.
  extra: {
    eas: {
      projectId: '002a6216-cec1-4fbb-ab15-02d057afb0ae',
    },
  },
  version: '0.3.0',
  scheme: 'mathfacts',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  // No `updates` or `runtimeVersion` key, ever (A17).
  ios: {
    bundleIdentifier: APP_ID,
    supportsTablet: true,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: [],
      // Required-reason API codes from Apple's list as recalled on 2026-12-06; confirm each
      // against Apple's current documentation when the first IPA's privacy report is checked.
      NSPrivacyAccessedAPITypes: [
        {
          // UserDefaults: app reads and writes its own defaults (CA92.1).
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
        },
        {
          // System boot time: monotonic clock for elapsed time (35F9.1).
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime',
          NSPrivacyAccessedAPITypeReasons: ['35F9.1'],
        },
        {
          // File timestamps: files inside the app container (C617.1).
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
          NSPrivacyAccessedAPITypeReasons: ['C617.1'],
        },
      ],
    },
  },
  android: {
    package: APP_ID,
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Explicit (A44): plugins/withBackupRules.ts limits backups to the encrypted SQLite folder.
    allowBackup: true,
    blockedPermissions: [
      'com.google.android.gms.permission.AD_ID',
      ...unusedModulePermissions,
      ...(isDev ? [] : [...networkPermissions, ...devOverlayPermissions, ...mergedLibraryPermissions]),
    ],
  },
  plugins: [
    'expo-router',
    // Prebuild applies the dev client's plugin whenever the package is installed, so it is listed
    // in every profile to turn its generated `exp+` scheme off outside development. Its iOS
    // local-network keys are stripped from release builds by a build phase the plugin adds
    // (checked by scripts/check-permissions.mjs).
    ['expo-dev-client', { addGeneratedScheme: isDev }],
    'expo-sqlite',
    'expo-font',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: '#ffffff',
      },
    ],
    'expo-status-bar',
    [
      'expo-audio',
      { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false },
    ],
    'expo-sharing',
    // Local native modules: diagnostics flag and build provenance (§6.13, A32). No permissions.
    './plugins/withMathFactsNative.js',
    // Android backup rules: only the SQLite folder, client-side encrypted (A44).
    './plugins/withBackupRules',
  ],
  experiments: {
    typedRoutes: true,
  },
};

export default config;
