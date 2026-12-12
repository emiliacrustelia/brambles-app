import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { checkDirect, checkLocal, checkLockPackages, checkNative, findNativeModules } from './check-deps.mjs';

const allow = { dependencies: { react: 'x' }, devDependencies: { jest: 'x' } };
const lock = (packages) => ({ lockfileVersion: 3, packages: { '': {}, ...packages } });

describe('check-deps: direct dependencies', () => {
  it('passes allowlisted exact pins', () => {
    assert.deepEqual(checkDirect({ dependencies: { react: '19.3.0' }, devDependencies: { jest: '30.5.2' } }, allow), []);
  });
  it('fails on a new direct dependency', () => {
    const p = checkDirect({ dependencies: { react: '19.3.0', leftpad: '1.0.0' } }, allow);
    assert.ok(p.some((x) => x.includes('leftpad')));
  });
  it('fails on a range instead of an exact pin', () => {
    assert.ok(checkDirect({ dependencies: { react: '^19.3.0' } }, allow).some((x) => x.includes('exact pin')));
    assert.ok(checkDirect({ dependencies: { react: '~19.3.0' } }, allow).some((x) => x.includes('exact pin')));
  });
  it('fails on a dev package moved to runtime', () => {
    assert.ok(checkDirect({ dependencies: { jest: '30.5.2' } }, allow).some((x) => x.includes('jest')));
  });
});

describe('check-deps: lockfile', () => {
  it('fails on expo-updates anywhere in the tree', () => {
    const { problems } = checkLockPackages(lock({ 'node_modules/x/node_modules/expo-updates': { version: '1.0.0' } }));
    assert.ok(problems.some((p) => p.includes('expo-updates')));
  });
  it('fails on analytics and crash SDKs', () => {
    for (const name of ['@sentry/react-native', 'posthog-react-native', '@react-native-firebase/analytics']) {
      const { problems } = checkLockPackages(lock({ [`node_modules/${name}`]: { version: '1.0.0' } }));
      assert.ok(problems.length > 0, name);
    }
  });
  it('fails on react-server-dom-webpack', () => {
    const { problems } = checkLockPackages(lock({ 'node_modules/react-server-dom-webpack': { version: '19.3.0' } }));
    assert.ok(problems.length > 0);
  });
  it('checks @react-native-community/cli-server-api against the fixed versions', () => {
    const at = (v) => checkLockPackages(lock({ 'node_modules/@react-native-community/cli-server-api': { version: v } })).problems;
    assert.ok(at('19.1.1').length > 0);
    assert.ok(at('18.0.0').length > 0);
    assert.deepEqual(at('19.1.2'), []);
    assert.deepEqual(at('20.0.0'), []);
  });
  it('fails on a vulnerable esbuild in the runtime tree, notes a dev-only one', () => {
    const runtime = checkLockPackages(lock({ 'node_modules/esbuild': { version: '0.18.20' } }));
    assert.ok(runtime.problems.length > 0);
    const dev = checkLockPackages(lock({ 'node_modules/esbuild': { version: '0.18.20', dev: true } }));
    assert.deepEqual(dev.problems, []);
    assert.equal(dev.warnings.length, 1);
    assert.deepEqual(checkLockPackages(lock({ 'node_modules/esbuild': { version: '0.25.12' } })).problems, []);
  });
});

describe('check-deps: native modules', () => {
  const tree = () => {
    const root = mkdtempSync(join(tmpdir(), 'native-'));
    const pkg = (rel, name, files = {}) => {
      const dir = join(root, rel);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name }));
      for (const [f, c] of Object.entries(files)) {
        mkdirSync(join(dir, f, '..'), { recursive: true });
        writeFileSync(join(dir, f), c);
      }
    };
    pkg('expo-haptics', 'expo-haptics', { 'expo-module.config.json': '{}' });
    pkg('plain-js', 'plain-js');
    pkg('react-native-svg', 'react-native-svg', { 'RNSVG.podspec': '' });
    pkg('@scope/nested-host/node_modules/sneaky-native', 'sneaky-native', { 'android/build.gradle': '' });
    pkg('@scope/nested-host', '@scope/nested-host');
    return root;
  };
  it('finds native modules at any depth and ignores plain JS', () => {
    const names = findNativeModules(tree()).map((m) => m.name);
    assert.deepEqual(names, ['expo-haptics', 'react-native-svg', 'sneaky-native']);
  });
  it('fails on a native module not on the allowlist', () => {
    const found = findNativeModules(tree());
    const problems = checkNative(found, { modules: { 'expo-haptics': 'x', 'react-native-svg': 'x' } });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /sneaky-native/);
  });
  it('fails on a banned native module even if allowlisted', () => {
    const problems = checkNative([{ name: 'expo-updates', path: 'x' }], { modules: { 'expo-updates': 'x' } });
    assert.match(problems[0], /banned/);
  });

  describe('local modules', () => {
    it('flags a local module that is not on localModules', () => {
      const found = [{ name: 'modules/diagnostics', path: 'x' }, { name: 'modules/new-thing', path: 'y' }];
      const problems = checkLocal(found, { modules: {}, localModules: { 'modules/diagnostics': 'ok' } });
      assert.equal(problems.length, 1);
      assert.match(problems[0], /modules\/new-thing/);
    });

    it('treats a missing localModules list as empty', () => {
      assert.equal(checkLocal([{ name: 'modules/diagnostics', path: 'x' }], { modules: {} }).length, 1);
    });
  });
});
