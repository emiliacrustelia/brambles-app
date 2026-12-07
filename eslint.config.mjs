// ESLint flat config: Expo's base plus the project's hard rules (PLAN §6.12, §11.5; A33, A36).
// In flat config a later block REPLACES an earlier block's options for the same rule, so the
// restricted-import and restricted-global lists are composed per scope from the pieces below.
import { createRequire } from 'node:module';
import { defineConfig } from 'eslint/config';
import expoFlat from 'eslint-config-expo/flat.js';

// npm nests Expo's TypeScript import resolver under eslint-config-expo, and eslint-plugin-import
// looks resolvers up by name from the linted file, so it can't find it and falls back to the
// `typescript` compiler package ("invalid interface"). Point Expo's resolver entry at the nested
// package's absolute path instead.
const requireFromExpo = createRequire(createRequire(import.meta.url).resolve('eslint-config-expo/package.json'));
const tsResolverPath = requireFromExpo.resolve('eslint-import-resolver-typescript');
const expoConfig = expoFlat.map((block) => {
  const resolvers = block.settings?.['import/resolver'];
  if (!resolvers || !('typescript' in resolvers)) return block;
  const { typescript: _ts, ...rest } = resolvers;
  return {
    ...block,
    settings: {
      ...block.settings,
      'import/resolver': { ...rest, [tsResolverPath]: { project: './tsconfig.json' } },
    },
  };
});

// ---- Banned modules (S2, A17, A36, A46): network, WebView/browser, updates, notifications,
// tracking, analytics, crash and ad SDKs.
const bannedModulePatterns = [
  {
    group: [
      'expo-updates',
      'expo-updates/*',
      'react-native-webview',
      'react-native-webview/*',
      'expo-web-browser',
      'expo-notifications',
      'expo-tracking-transparency',
      'expo-network',
      'expo-insights',
      'expo-application/*install*',
      '@sentry/*',
      'sentry-*',
      '@react-native-firebase/*',
      'firebase',
      'firebase/*',
      '@segment/*',
      'mixpanel*',
      '@amplitude/*',
      'amplitude-*',
      'posthog*',
      '@bugsnag/*',
      'bugsnag*',
      '@datadog/*',
      'react-native-google-mobile-ads',
      'axios',
      'socket.io-client',
    ],
    message: 'Banned: the app is offline and sends no data (S2, A17, A36, §6.12).',
  },
];

// Linking is allowed only under app/parent/ (A36, A40).
const linkingPaths = [
  {
    name: 'react-native',
    importNames: ['Linking'],
    message: 'Linking is allowed only under app/parent/ (A36, A40).',
  },
  { name: 'expo-linking', message: 'expo-linking is allowed only under app/parent/ (A36, A40).' },
];

// The engine is pure TypeScript (§6.1, §6.4, rule 10).
const enginePatterns = [
  {
    group: ['react', 'react/*', 'react-native', 'react-native/*', 'react-native-*', 'expo', 'expo-*', 'expo/*', '@expo/*'],
    message: 'src/engine must not import React, React Native or Expo (§6.1, §6.12).',
  },
];

const restrictedImports = ({ linking = true, engine = false } = {}) => [
  'error',
  {
    paths: linking ? linkingPaths : [],
    patterns: [...bannedModulePatterns, ...(engine ? enginePatterns : [])],
  },
];

// ---- Banned globals.
const networkGlobals = [
  { name: 'fetch', message: 'fetch is banned: the app is offline by construction (S2, §6.12).' },
  { name: 'XMLHttpRequest', message: 'XMLHttpRequest is banned (S2, §6.12).' },
  { name: 'WebSocket', message: 'WebSocket is banned (S2, §6.12).' },
  { name: 'EventSource', message: 'EventSource is banned (A36, §6.12).' },
];
const playGlobals = [
  {
    name: 'setInterval',
    message: 'No setInterval in play code: schedule a timeout for the next visible change (A33).',
  },
];
const restrictedGlobals = ({ play = false } = {}) => [
  'error',
  ...networkGlobals,
  ...(play ? playGlobals : []),
];

// ---- Network sinks reached through syntax rather than a global name (A36).
const REMOTE = '/^(https?:|wss?:|ftp:)?\\/\\//i';
const networkSinkSyntax = [
  {
    selector: `MemberExpression[property.name=/^(fetch|XMLHttpRequest|WebSocket|EventSource)$/][object.name=/^(global|globalThis|window|self)$/]`,
    message: 'Network APIs are banned however they are reached (S2, §6.12).',
  },
  {
    selector: `Property[key.name='uri'] > Literal[value=${REMOTE}]`,
    message: 'Remote URIs are banned (images, sounds, fonts): bundle assets instead (A36).',
  },
  {
    selector: `Property[key.name='uri'] > TemplateLiteral > TemplateElement[value.raw=${REMOTE}]`,
    message: 'Remote URIs are banned (images, sounds, fonts): bundle assets instead (A36).',
  },
  {
    selector: `JSXAttribute[name.name=/^(source|src|uri|href)$/] Literal[value=${REMOTE}]`,
    message: 'Remote sources are banned: bundle assets instead (A36).',
  },
  {
    selector: `CallExpression[callee.name='useFonts'] Literal[value=${REMOTE}]`,
    message: 'Fonts must be bundled, never loaded from a URL (A36).',
  },
  {
    selector: `CallExpression[callee.property.name='loadAsync'] Literal[value=${REMOTE}]`,
    message: 'Fonts and assets must be bundled, never loaded from a URL (A36).',
  },
  {
    selector: `MemberExpression[object.name='Asset'][property.name='fromURI']`,
    message: 'Asset.fromURI is banned: bundle assets with require() (A36).',
  },
  {
    selector: `:matches(MemberExpression, ImportSpecifier) :matches(Identifier[name=/^(downloadAsync|downloadFileAsync|createDownloadResumable|uploadAsync|createUploadTask)$/])`,
    message: 'File download and upload APIs are banned (A36).',
  },
];

export default defineConfig([
  {
    ignores: [
      'node_modules/**',
      'ios/**',
      'android/**',
      '.expo/**',
      'dist/**',
      'coverage/**',
      'design/**',
      'docs/**',
      '.claude/**',
      'expo-env.d.ts',
      'scripts/__fixtures__/**',
      'src/db/migrations/**',
    ],
  },
  ...expoConfig,

  // Everywhere: no console. The log() wrapper is the only exception (§6.13, rule 5).
  {
    rules: {
      'no-console': 'error',
    },
  },

  // App code: offline and no-SDK rules.
  {
    files: ['src/**/*.{ts,tsx,js,jsx}', 'app/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-imports': restrictedImports(),
      'no-restricted-globals': restrictedGlobals(),
      'no-restricted-syntax': ['error', ...networkSinkSyntax],
    },
  },
  // Parent area: Linking allowed.
  {
    files: ['app/parent/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-imports': restrictedImports({ linking: false }),
    },
  },
  // Engine purity.
  {
    files: ['src/engine/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-imports': restrictedImports({ engine: true }),
    },
  },
  // Play code: no setInterval (A33).
  {
    files: ['src/ui/game/**/*.{ts,tsx}', 'src/features/play/**/*.{ts,tsx}', 'app/play/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': restrictedGlobals({ play: true }),
    },
  },
  // The log() wrapper may use console.
  {
    files: ['src/platform/log.ts'],
    rules: {
      'no-console': 'off',
    },
  },
  // CI scripts and Node tooling print to the terminal.
  {
    files: ['scripts/**/*.{js,mjs,cjs}', '*.config.{js,mjs,cjs,ts}', 'metro.config.js'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        URL: 'readonly',
        __dirname: 'readonly',
        require: 'readonly',
        module: 'writable',
        exports: 'writable',
      },
    },
    rules: {
      'no-console': 'off',
    },
  },
]);
