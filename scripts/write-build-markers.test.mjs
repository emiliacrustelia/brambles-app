import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { markerLines } from './write-build-markers.mjs';

describe('write-build-markers', () => {
  it('writes nothing outside EAS Build', () => {
    assert.deepEqual(markerLines({ EAS_BUILD_GIT_COMMIT_HASH: 'abcdef1', EAS_BUILD_ID: 'x' }), []);
  });

  it('writes the git SHA and build ID on EAS Build', () => {
    assert.deepEqual(markerLines({ EAS_BUILD: 'true', EAS_BUILD_GIT_COMMIT_HASH: 'abcdef1234567', EAS_BUILD_ID: '1b2c3d4e-0000-4a5b-9c8d-123456789abc' }), [
      'EXPO_PUBLIC_GIT_SHA=abcdef1234567',
      'EXPO_PUBLIC_EAS_BUILD_ID=1b2c3d4e-0000-4a5b-9c8d-123456789abc',
    ]);
  });

  it('drops values that are not a SHA or a build ID, so nothing else reaches .env.local', () => {
    assert.deepEqual(markerLines({ EAS_BUILD: 'true', EAS_BUILD_GIT_COMMIT_HASH: 'abc\nEXPO_PUBLIC_X=1', EAS_BUILD_ID: 'a b' }), []);
  });
});
