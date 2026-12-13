// Tests for e2e/run.sh with stub tools: version pin, checksum, telemetry off, never fetches.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const RUN = new URL('./run.sh', import.meta.url).pathname;
const SRC = readFileSync(RUN, 'utf8');

function stubs(version) {
  const dir = mkdtempSync(join(tmpdir(), 'e2e-run-'));
  mkdirSync(join(dir, 'maestro/bin'), { recursive: true });
  mkdirSync(join(dir, 'jdk/bin'), { recursive: true });
  const m = join(dir, 'maestro/bin/maestro');
  // Prints the version for --version, otherwise the telemetry env and the arguments.
  writeFileSync(
    m,
    `#!/bin/sh\nif [ "$1" = "--version" ]; then echo ${version}; exit 0; fi\necho "ANALYTICS=$MAESTRO_CLI_NO_ANALYTICS NOTIFY=$MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED ARGS=$*"\n`,
  );
  chmodSync(m, 0o755);
  writeFileSync(join(dir, 'jdk/bin/java'), '#!/bin/sh\n');
  chmodSync(join(dir, 'jdk/bin/java'), 0o755);
  return dir;
}

function run(dir, args, extraEnv = {}) {
  return spawnSync('bash', [RUN, ...args], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      HOME: dir,
      MAESTRO_HOME: join(dir, 'maestro'),
      E2E_JAVA_HOME: join(dir, 'jdk'),
      MAESTRO_ZIP: join(dir, 'absent.zip'),
      ...extraEnv,
    },
  });
}

test('sets both Maestro telemetry switches, always', () => {
  assert.match(SRC, /^export MAESTRO_CLI_NO_ANALYTICS=1$/m);
  assert.match(SRC, /^export MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true$/m);
  const dir = stubs('2.13.0');
  const r = run(dir, ['android']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /ANALYTICS=1 NOTIFY=true/);
  assert.match(r.stdout, /e2e\/flows/);
});

test('pins the version and a real checksum (no placeholder), and fetches nothing', () => {
  assert.match(SRC, /MAESTRO_VERSION="2\.13\.0"/);
  assert.match(SRC, /MAESTRO_SHA256="[0-9a-f]{64}"/);
  assert.match(SRC, /JDK_SHA256="[0-9a-f]{64}"/);
  assert.doesNotMatch(SRC, /PLACEHOLDER|TODO|REPLACE/i);
  const code = SRC.split('\n').filter((l) => !l.trim().startsWith('#') && !/_URL=|^\s+(Maestro|Java)/.test(l)).join('\n');
  assert.doesNotMatch(code, /\b(curl|wget|brew|npm install|sdkman)\b/);
});

test('refuses a version other than 2.13.0', () => {
  const r = run(stubs('2.12.0'), ['android']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /expected exactly 2\.13\.0/);
});

test('refuses a zip whose checksum differs', () => {
  const dir = stubs('2.13.0');
  const zip = join(dir, 'maestro.zip');
  writeFileSync(zip, 'not maestro');
  const r = run(dir, ['android'], { MAESTRO_ZIP: zip });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /checksum mismatch/);
});

test('missing tools print the URLs and checksums and exit non-zero', () => {
  const dir = mkdtempSync(join(tmpdir(), 'e2e-run-'));
  const r = run(dir, ['ios']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /github\.com\/mobile-dev-inc\/maestro/);
  assert.match(r.stderr, /ccc536679ed35e3a84b7e9e5c364f2371204c291fb331fec8c00e3e496dda5ff/);
});

test('iOS excludes the android-only flow; Android does not', () => {
  const dir = stubs('2.13.0');
  assert.match(run(dir, ['ios']).stdout, /--exclude-tags android-only,needs-fixture/);
  assert.match(run(dir, ['android']).stdout, /--exclude-tags needs-fixture/);
  assert.doesNotMatch(run(dir, ['android']).stdout, /android-only/);
});

test('flows: every flow file has an appId and only flow 7 is android-only', () => {
  const dir = new URL('./flows/', import.meta.url).pathname;
  const files = readdirSync(dir).filter((f) => f.endsWith('.yaml'));
  assert.ok(files.length >= 7);
  for (const f of files) {
    const text = readFileSync(join(dir, f), 'utf8');
    assert.match(text, /^appId: com\.example\.mathfacts$/m, f);
    assert.equal(/android-only/.test(text), f.startsWith('07-'), f);
    assert.equal(/^tags:.*needs-fixture/m.test(text), f.startsWith('06b-'), f);
    assert.doesNotMatch(text, /https?:\/\//, `${f} must not mention a web URL`);
  }
});
