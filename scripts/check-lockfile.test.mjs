import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { checkLockfile } from './check-lockfile.mjs';

const ok = { resolved: 'https://registry.npmjs.org/a/-/a-1.0.0.tgz', integrity: 'sha512-abc', version: '1.0.0' };
const lock = (packages) => ({ lockfileVersion: 3, packages: { '': { name: 'x' }, ...packages } });

describe('check-lockfile', () => {
  it('passes registry URLs with sha512', () => {
    assert.deepEqual(checkLockfile(lock({ 'node_modules/a': ok })), []);
  });
  it('passes the real lockfile', () => {
    assert.deepEqual(checkLockfile(JSON.parse(readFileSync('package-lock.json', 'utf8'))), []);
  });
  for (const [label, entry] of [
    ['a git URL', { ...ok, resolved: 'git+ssh://git@github.com/x/a.git#abc' }],
    ['a tarball URL elsewhere', { ...ok, resolved: 'https://evil.example/a-1.0.0.tgz' }],
    ['a registry look-alike', { ...ok, resolved: 'https://registry.npmjs.org.evil.example/a.tgz' }],
    ['a file path', { ...ok, resolved: 'file:../a' }],
    ['a sha1 integrity', { ...ok, integrity: 'sha1-abc' }],
    ['no integrity', { resolved: ok.resolved, version: '1.0.0' }],
    ['no resolved', { integrity: ok.integrity, version: '1.0.0' }],
    ['a link', { link: true, resolved: '../a' }],
  ]) {
    it(`fails on ${label}`, () => {
      assert.equal(checkLockfile(lock({ 'node_modules/a': entry })).length > 0, true);
    });
  }
  it('fails on an old lockfile version', () => {
    assert.ok(checkLockfile({ lockfileVersion: 2, packages: {} }).length > 0);
  });
  it('accepts bundled dependencies without their own URL', () => {
    assert.deepEqual(checkLockfile(lock({ 'node_modules/a': ok, 'node_modules/a/node_modules/b': { inBundle: true, version: '1.0.0' } })), []);
  });
});
