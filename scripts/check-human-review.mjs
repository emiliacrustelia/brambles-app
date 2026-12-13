#!/usr/bin/env node
// Human-review gate (CLAUDE.md rule 8, .claude/rules/play-timers.md, native-config.md): a pull
// request that touches timers, pause/resume, deadlines, the session effect runner, native
// modules or config plugins needs the label `human-reviewed`. CI passes the PR's labels (from
// the event payload) and the changed files.
//
// Usage: node scripts/check-human-review.mjs --labels '<JSON array>' --base <ref> [--head <ref>]
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LABEL = 'human-reviewed';
export const REVIEW_PATHS = [
  /^src\/engine\/game\//,
  /^src\/engine\/npc\//,
  /^src\/state\//,
  /^src\/platform\//,
  /^src\/ui\/variants\/Timer\//,
  // The play clock, play layout and play screen drive the display timers and pause (§6.9, §6.11).
  /^src\/ui\/game\//,
  /^src\/features\/play\//,
  /^app\/play\//,
  /^modules\//,
  /^plugins\//,
  // Native config, build profiles and the build hook decide permissions and what ships (native-config.md, A38).
  /^app\.config\.ts$/,
  /^eas\.json$/,
  /^package\.json$/,
  /^scripts\/write-build-markers\.mjs$/,
  // Diagnostics installs the global error handlers and reads native exit records (§6.13).
  /^src\/diagnostics\//,
];

export function checkHumanReview({ changedFiles, labels }) {
  const needs = changedFiles.filter((f) => REVIEW_PATHS.some((re) => re.test(f)));
  if (needs.length === 0 || labels.includes(LABEL)) return [];
  return [`these changes need the PR label "${LABEL}" after a person reviews them:\n  ${needs.join('\n  ')}`];
}

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function main() {
  const base = arg('base');
  if (!base) {
    console.log('check-human-review: not a pull request (no --base); skipped.');
    return;
  }
  const head = arg('head') ?? 'HEAD';
  let labels = [];
  try {
    labels = JSON.parse(arg('labels') ?? '[]');
  } catch {
    console.error('check-human-review: --labels must be a JSON array');
    process.exit(2);
  }
  const mergeBase = execFileSync('git', ['merge-base', base, head], { encoding: 'utf8' }).trim();
  const changedFiles = execFileSync('git', ['diff', '--name-only', mergeBase, head], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
  const problems = checkHumanReview({ changedFiles, labels });
  if (problems.length) {
    console.error(`check-human-review FAILED: ${problems.join('\n')}`);
    process.exit(1);
  }
  console.log('check-human-review OK.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
