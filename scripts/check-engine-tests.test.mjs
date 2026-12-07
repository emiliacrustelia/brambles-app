import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { findUntested, isTypeOnlyModule } from './check-engine-tests.mjs';

describe('check-engine-tests', () => {
  it('treats type-only modules as exempt', () => {
    assert.ok(isTypeOnlyModule("import type { A } from './a';\nexport type B = A;\nexport interface C { x: number }\nexport type { D } from './d';"));
  });
  it('treats modules with runtime code as needing tests', () => {
    assert.ok(!isTypeOnlyModule('export const RULES_VERSION = 1;'));
    assert.ok(!isTypeOnlyModule('export function step() {}'));
    assert.ok(!isTypeOnlyModule("export type A = 1;\nexport enum Op { Add }"));
    assert.ok(!isTypeOnlyModule("export { step } from './step';"));
  });
  it('finds runtime modules without a sibling test, at any depth', () => {
    const root = mkdtempSync(join(tmpdir(), 'engine-'));
    mkdirSync(join(root, 'game'));
    writeFileSync(join(root, 'rng.ts'), 'export const x = 1;');
    writeFileSync(join(root, 'rng.test.ts'), '');
    writeFileSync(join(root, 'bag.ts'), 'export const y = 1;');
    writeFileSync(join(root, 'game', 'types.ts'), 'export type T = 1;');
    writeFileSync(join(root, 'game', 'step.ts'), 'export function step() {}');
    const missing = findUntested(root).map((p) => p.slice(root.length + 1));
    assert.deepEqual(missing, ['bag.ts', join('game', 'step.ts')]);
  });
  it('passes when there is no engine folder yet', () => {
    assert.deepEqual(findUntested(join(tmpdir(), 'does-not-exist-engine')), []);
  });
});
