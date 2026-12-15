import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkEasJson, checkSourceMention, effectiveEnv, run } from './check-e2e-flag.mjs';

const good = () => ({
  build: {
    base: { node: '1' },
    development: { extends: 'base', developmentClient: true, env: { EXPO_PUBLIC_BUILD_PROFILE: 'development' } },
    preview: { extends: 'base', env: { EXPO_PUBLIC_BUILD_PROFILE: 'preview' } },
    production: { extends: 'base', env: { EXPO_PUBLIC_BUILD_PROFILE: 'production' } },
    e2e: { extends: 'base', env: { EXPO_PUBLIC_BUILD_PROFILE: 'e2e', EXPO_PUBLIC_E2E: '1' } },
  },
  submit: { production: {} },
});

test('a correct eas.json passes', () => assert.deepEqual(checkEasJson(good()), []));

test('production and preview cannot set the flag, directly or through extends', () => {
  for (const name of ['production', 'preview', 'development']) {
    const eas = good();
    eas.build[name].env.EXPO_PUBLIC_E2E = '1';
    assert.match(checkEasJson(eas).join(), new RegExp(`profile ${name} sets`));
  }
  const eas = good();
  eas.build.base.env = { EXPO_PUBLIC_E2E: '1' };
  const problems = checkEasJson(eas).join();
  assert.match(problems, /profile production sets/);
  assert.match(problems, /profile preview sets/);
});

test('a profile extending e2e inherits the flag and is rejected', () => {
  const eas = good();
  eas.build.production.extends = 'e2e';
  assert.equal(effectiveEnv(eas.build, 'production').EXPO_PUBLIC_E2E, '1');
  assert.match(checkEasJson(eas).join(), /profile production sets/);
});

test('the e2e profile must set the flag, not be a dev client and not be submitted', () => {
  let eas = good();
  delete eas.build.e2e.env.EXPO_PUBLIC_E2E;
  assert.match(checkEasJson(eas).join(), /must set EXPO_PUBLIC_E2E/);
  eas = good();
  eas.build.e2e.developmentClient = true;
  assert.match(checkEasJson(eas).join(), /development client/);
  eas = good();
  eas.submit.e2e = {};
  assert.match(checkEasJson(eas).join(), /must not be submitted/);
  eas = good();
  delete eas.build.e2e;
  assert.match(checkEasJson(eas).join(), /e2e is missing/);
});

test('source mentions: allowlist, tests and the engine', () => {
  assert.deepEqual(checkSourceMention('src/features/gate/challenge.ts', 'process.env.EXPO_PUBLIC_E2E'), []);
  assert.deepEqual(checkSourceMention('src/platform/clock.test.ts', 'EXPO_PUBLIC_E2E'), []);
  // C8 v7: no time scale, so the clocks may not read the flag.
  for (const clock of ['src/platform/clock.ts', 'src/platform/wallClock.ts']) {
    assert.match(checkSourceMention(clock, 'process.env.EXPO_PUBLIC_E2E')[0], /not on the allowlist/);
  }
  assert.deepEqual(checkSourceMention('src/ui/Foo.tsx', 'nothing'), []);
  assert.match(checkSourceMention('src/ui/Foo.tsx', 'EXPO_PUBLIC_E2E')[0], /not on the allowlist/);
  assert.match(checkSourceMention('src/engine/game/x.ts', 'EXPO_PUBLIC_E2E')[0], /engine must never/);
  assert.match(checkSourceMention('src/engine/game/x.test.ts', 'EXPO_PUBLIC_E2E')[0], /engine must never/);
});

test('the real repository passes, and its production and preview profiles lack the flag', () => {
  const root = new URL('..', import.meta.url).pathname;
  assert.deepEqual(run(root), []);
  const eas = JSON.parse(readFileSync(new URL('../eas.json', import.meta.url), 'utf8'));
  for (const name of ['production', 'preview']) {
    assert.equal('EXPO_PUBLIC_E2E' in effectiveEnv(eas.build, name), false);
  }
  assert.equal(effectiveEnv(eas.build, 'e2e').EXPO_PUBLIC_E2E, '1');
});
