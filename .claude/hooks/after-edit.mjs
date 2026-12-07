#!/usr/bin/env node
// PostToolUse hook (Edit|Write), registered in .claude/settings.json.
// 1. A fast text scan for the project's hard bans (network APIs, data-sending SDKs, console,
//    engine purity, setInterval in play code).
// 2. ESLint on the edited file, once ESLint is installed.
// Exit 2 shows stderr to Claude (the edit already happened), so Claude fixes it right away.
// Exit 0 in every other case, including when the project is not scaffolded yet.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';

let input = {};
try {
  input = JSON.parse(readFileSync(0, 'utf8') || '{}');
} catch {
  process.exit(0);
}

const file = String(input?.tool_input?.file_path ?? '');
if (!/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(file) || file.includes('node_modules') || !existsSync(file)) {
  process.exit(0);
}

// Find the checkout root that holds this file (works inside .claude/worktrees/<name>/ too).
let root = dirname(file);
while (root !== dirname(root) && !existsSync(join(root, 'package.json'))) root = dirname(root);
if (!existsSync(join(root, 'package.json'))) process.exit(0);
const rel = relative(root, file).replace(/\\/g, '/');

const problems = [];
const inApp = rel.startsWith('src/') || rel.startsWith('app/');
const isTest = /\.test\.(ts|tsx)$/.test(rel) || rel.startsWith('test/');

if (inApp && !isTest) {
  const src = readFileSync(file, 'utf8');
  const bans = [
    [/\bfetch\s*\(/, 'fetch() is banned: the app is offline by construction (S2, §6.12)'],
    [/\bXMLHttpRequest\b/, 'XMLHttpRequest is banned (S2, §6.12)'],
    [/\bWebSocket\b/, 'WebSocket is banned (S2, §6.12)'],
    [/\bEventSource\b/, 'EventSource is banned (A36, §6.12)'],
    [/from\s+['"](@sentry\/|sentry-|firebase|@react-native-firebase\/|expo-updates|react-native-webview|expo-web-browser|expo-notifications|expo-tracking-transparency|@segment\/|mixpanel|@amplitude\/|amplitude-|posthog|bugsnag|@datadog\/)/,
      'This module sends data or adds a banned capability (S2, A17, A46)'],
    [/\bconsole\.(log|info|warn|error|debug|trace)\s*\(/, 'console.* is banned: use the log() wrapper and never log child data (§6.12, §6.13)'],
  ];
  for (const [re, msg] of bans) if (re.test(src) && !rel.endsWith('src/platform/log.ts')) problems.push(msg);

  if (rel.startsWith('src/engine/') && /from\s+['"](react|react-native|expo[^'"]*)['"]/.test(src)) {
    problems.push('src/engine must not import react, react-native or expo-* (§6.1, §6.12)');
  }
  if (/^(src\/ui\/game|src\/features\/play|app\/play)\//.test(rel) && /\bsetInterval\s*\(/.test(src)) {
    problems.push('No setInterval in play code: schedule a timeout for the next visible change (A33, §6.9)');
  }
}

const eslint = join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'eslint.cmd' : 'eslint');
if (existsSync(eslint)) {
  const r = spawnSync(eslint, ['--max-warnings=0', '--no-warn-ignored', file], {
    cwd: root,
    encoding: 'utf8',
    timeout: 50_000,
  });
  if (r.status !== 0 && r.status !== null) {
    const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').slice(-40).join('\n');
    problems.push(`ESLint failed on ${rel}:\n${out}`);
  }
}

if (problems.length) {
  process.stderr.write(`Project rules check on ${rel}:\n- ${problems.join('\n- ')}\n`);
  process.exit(2);
}
process.exit(0);
