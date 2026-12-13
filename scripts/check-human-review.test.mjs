import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkHumanReview, LABEL } from './check-human-review.mjs';

describe('check-human-review', () => {
  for (const file of [
    'src/engine/game/deadlines.ts',
    'src/engine/npc/npc.ts',
    'src/state/sessionStore.ts',
    'src/platform/appState.ts',
    'src/ui/variants/Timer/Bar.tsx',
    'src/ui/game/usePlayClock.ts',
    'src/features/play/PlayScreen.tsx',
    'app/play/[gameId].tsx',
    'modules/frame-rate/index.ts',
    'plugins/withBackupRules.ts',
    'app.config.ts',
    'eas.json',
    'package.json',
    'scripts/write-build-markers.mjs',
    'src/diagnostics/install.ts',
  ]) {
    it(`requires the label for ${file}`, () => {
      assert.equal(checkHumanReview({ changedFiles: [file], labels: [] }).length, 1);
      assert.deepEqual(checkHumanReview({ changedFiles: [file], labels: [LABEL] }), []);
    });
  }
  it('does not require it elsewhere', () => {
    assert.deepEqual(checkHumanReview({ changedFiles: ['src/engine/rng.ts', 'src/ui/primitives/Button.tsx', 'docs/PROGRESS.md', 'package-lock.json', 'app/parent/index.tsx'], labels: [] }), []);
  });
  it('ignores other labels', () => {
    assert.equal(checkHumanReview({ changedFiles: ['src/state/appStore.ts'], labels: ['urgent-dependency'] }).length, 1);
  });
});
