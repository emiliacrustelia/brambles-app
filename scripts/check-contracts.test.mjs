import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { addedChangelogRows, checkContracts, contractPaths, matchesContract } from './check-contracts.mjs';

const md = readFileSync('docs/CONTRACTS.md', 'utf8');

describe('check-contracts', () => {
  it('reads every contract path from docs/CONTRACTS.md', () => {
    const paths = contractPaths(md);
    for (const p of ['src/engine/game/types.ts', 'src/engine/ports.ts', 'src/db/migrations/**', 'src/db/types.ts', 'docs/ROUTES.md']) {
      assert.ok(paths.includes(p), `missing ${p} in ${paths.join(', ')}`);
    }
  });

  it('matches files under a ** contract path', () => {
    const paths = contractPaths(md);
    assert.ok(matchesContract('src/db/migrations/0000_init.sql', paths));
    assert.ok(matchesContract('src/db/migrations/meta/_journal.json', paths));
    assert.ok(!matchesContract('src/db/repos/profiles.ts', paths));
    assert.ok(!matchesContract('src/engine/game/step.ts', paths));
  });

  it('passes when no contract file changed', () => {
    assert.deepEqual(checkContracts({ changedFiles: ['src/ui/RouteStub.tsx'], contractsMd: md, contractsDiff: '' }), []);
  });

  it('fails when a contract file changed without a changelog row', () => {
    const problems = checkContracts({ changedFiles: ['src/engine/ports.ts'], contractsMd: md, contractsDiff: '' });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /src\/engine\/ports\.ts/);
  });

  it('fails when CONTRACTS.md changed somewhere other than the changelog', () => {
    const diff = ['--- a/docs/CONTRACTS.md', '+++ b/docs/CONTRACTS.md', '@@', ' ## Contract files', '+| C12 | New | `x.ts` | §1 | planned |'].join('\n');
    assert.equal(checkContracts({ changedFiles: ['src/engine/ports.ts'], contractsMd: md, contractsDiff: diff }).length, 1);
  });

  it('passes when the changelog gets a new row', () => {
    const diff = [
      '--- a/docs/CONTRACTS.md',
      '+++ b/docs/CONTRACTS.md',
      '@@',
      ' ## Changelog',
      ' ',
      ' | Version | Date | Contract | Change | Why |',
      ' | --- | --- | --- | --- | --- |',
      ' | 0 | (kit) | all | Planned list only | Filled in by `/02-contracts` |',
      '+| 1 | 2026-12-07 | C3 | Add WallClock.now | Pause cap |',
    ].join('\n');
    assert.equal(addedChangelogRows(diff).length, 1);
    assert.deepEqual(checkContracts({ changedFiles: ['src/engine/ports.ts'], contractsMd: md, contractsDiff: diff }), []);
  });
});
