import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gate } from './osv-gate.mjs';

const lock = {
  lockfileVersion: 3,
  packages: {
    '': {},
    'node_modules/runtime-lib': { version: '1.0.0' },
    'node_modules/dev-lib': { version: '2.0.0', dev: true },
    'node_modules/a/node_modules/both': { version: '3.0.0', dev: true },
    'node_modules/both': { version: '3.0.0' },
  },
};
const finding = (name, version, id, score, label) => ({
  results: [
    {
      packages: [
        {
          package: { name, version, ecosystem: 'npm' },
          vulnerabilities: [{ id, database_specific: label ? { severity: label } : {} }],
          groups: score === undefined ? [] : [{ ids: [id], max_severity: String(score) }],
        },
      ],
    },
  ],
});

describe('osv-gate', () => {
  it('fails on a high runtime finding', () => {
    assert.equal(gate(finding('runtime-lib', '1.0.0', 'GHSA-1', 7.5), lock).failures.length, 1);
  });
  it('fails on a critical label without a score', () => {
    assert.equal(gate(finding('runtime-lib', '1.0.0', 'GHSA-2', undefined, 'CRITICAL'), lock).failures.length, 1);
  });
  it('notes a moderate runtime finding', () => {
    const r = gate(finding('runtime-lib', '1.0.0', 'GHSA-3', 5.3, 'MODERATE'), lock);
    assert.deepEqual([r.failures.length, r.notes.length], [0, 1]);
  });
  it('notes a high finding that is dev-only', () => {
    const r = gate(finding('dev-lib', '2.0.0', 'GHSA-4', 9.8), lock);
    assert.deepEqual([r.failures.length, r.notes.length], [0, 1]);
  });
  it('counts a package as runtime if any installed copy is runtime', () => {
    assert.equal(gate(finding('both', '3.0.0', 'GHSA-5', 8.1), lock).failures.length, 1);
  });
  it('fails closed for a package the lockfile does not know', () => {
    assert.equal(gate(finding('mystery', '0.1.0', 'GHSA-6', 7.0), lock).failures.length, 1);
  });
  it('passes an empty report', () => {
    assert.deepEqual(gate({ results: [] }, lock), { failures: [], notes: [] });
  });
});
