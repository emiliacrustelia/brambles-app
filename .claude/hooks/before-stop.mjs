#!/usr/bin/env node
// Stop hook, registered in .claude/settings.json.
// When Claude is about to finish a turn and TypeScript files changed, run `npm run typecheck`.
// On failure, exit 2: Claude gets the errors and keeps working. It blocks at most once in a row
// (stop_hook_active), skips when nothing TypeScript changed, and skips before the project exists.
// Set CLAUDE_SKIP_STOP_TYPECHECK=1 to turn it off for a session.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

let input = {};
try {
  input = JSON.parse(readFileSync(0, 'utf8') || '{}');
} catch {
  process.exit(0);
}
if (input.stop_hook_active || process.env.CLAUDE_SKIP_STOP_TYPECHECK) process.exit(0);

const root = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
const pkgPath = join(root, 'package.json');
if (!existsSync(pkgPath) || !existsSync(join(root, 'node_modules', '.bin', 'tsc'))) process.exit(0);
let pkg = {};
try {
  pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
} catch {
  process.exit(0);
}
if (!pkg.scripts?.typecheck) process.exit(0);

const status = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' });
const changedTs = (status.stdout || '').split('\n').some((l) => /\.(ts|tsx)"?$/.test(l.trim()));
if (!changedTs) process.exit(0);

const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', '-s', 'typecheck'], {
  cwd: root,
  encoding: 'utf8',
  timeout: 110_000,
});
if (r.status === 0 || r.status === null) process.exit(0);

const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').slice(-60).join('\n');
process.stderr.write(`npm run typecheck fails. Fix these before finishing (or say why not):\n${out}\n`);
process.exit(2);
