// Jest projects (PLAN §14): engine (pure TS, node), components (jest-expo, React Native),
// sql (node + better-sqlite3). Timers in play code use the fake clock, never real time.
const fs = require('node:fs');
const path = require('node:path');

// The engine's 95% line threshold applies once engine source exists (Jest fails a threshold
// whose path has no files).
function hasEngineSource(dir = path.join(__dirname, 'src/engine')) {
  if (!fs.existsSync(dir)) return false;
  return fs.readdirSync(dir, { withFileTypes: true }).some((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return hasEngineSource(p);
    return /\.tsx?$/.test(e.name) && !/\.(test|d)\.tsx?$/.test(e.name);
  });
}

const moduleNameMapper = { '^@/(.*)$': '<rootDir>/src/$1' };

/** @type {import('jest').Config} */
module.exports = {
  projects: [
    {
      displayName: 'engine',
      preset: 'jest-expo/node',
      testEnvironment: 'node',
      roots: ['<rootDir>/src/engine'],
      testMatch: ['**/*.test.ts'],
      moduleNameMapper,
    },
    {
      displayName: 'components',
      preset: 'jest-expo',
      roots: ['<rootDir>/app', '<rootDir>/src', '<rootDir>/test'],
      testMatch: ['**/*.test.ts', '**/*.test.tsx'],
      testPathIgnorePatterns: ['/node_modules/', '<rootDir>/src/engine/', '<rootDir>/test/sql/'],
      moduleNameMapper,
      // Reanimated 4 / Worklets: their resolver picks the web (non-native) implementation under
      // Jest, and setUpTests registers Reanimated's test helpers (PLAN §14).
      resolver: 'react-native-reanimated/jest/resolver',
      setupFilesAfterEnv: ['<rootDir>/test/setup/reanimated.ts'],
    },
    {
      displayName: 'sql',
      preset: 'jest-expo/node',
      testEnvironment: 'node',
      roots: ['<rootDir>/test/sql'],
      testMatch: ['**/*.test.ts'],
      moduleNameMapper,
    },
  ],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.test.{ts,tsx}', '!src/**/*.d.ts', '!src/theme/themes.ts'],
  coverageThreshold: hasEngineSource() ? { './src/engine/': { lines: 95 } } : undefined,
};
