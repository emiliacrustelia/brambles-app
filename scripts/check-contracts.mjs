#!/usr/bin/env node
// Contract guard (docs/CONTRACTS.md, CLAUDE.md rule 6): a change to any contract file must come
// with a new row in the CONTRACTS.md changelog. On a pull request the base is the PR's base
// branch; locally it is origin/main (skipped with a note when there is no base to compare).
//
// Usage: node scripts/check-contracts.mjs [--base <git ref>]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Contract paths from the "File(s)" column of the contracts table (backticked). */
export function contractPaths(contractsMd) {
  const section = contractsMd.split(/^## /m).find((s) => s.startsWith('Contract files')) ?? '';
  const paths = [];
  for (const line of section.split('\n')) {
    if (!/^\|\s*C\d+\s*\|/.test(line)) continue;
    const cells = line.split('|').map((c) => c.trim());
    const files = cells[3] ?? '';
    for (const m of files.matchAll(/`([^`]+)`/g)) paths.push(m[1]);
  }
  return paths;
}

function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      re += '.*';
      i++;
      if (glob[i + 1] === '/') i++;
    } else if (c === '*') re += '[^/]*';
    else re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export function matchesContract(file, paths) {
  return paths.some((p) => globToRegExp(p).test(file));
}

/** Rows added to the changelog table in the diff of CONTRACTS.md. */
export function addedChangelogRows(contractsDiff) {
  let inChangelog = false;
  const rows = [];
  for (const line of contractsDiff.split('\n')) {
    const text = line.slice(1);
    if (/^## Changelog/.test(text)) inChangelog = true;
    else if (/^## /.test(text)) inChangelog = false;
    if (inChangelog && line.startsWith('+') && !line.startsWith('+++') && /^\|\s*[^|\s-][^|]*\|/.test(text)) {
      if (!/^\|\s*Version\s*\|/.test(text)) rows.push(text);
    }
  }
  return rows;
}

export function checkContracts({ changedFiles, contractsMd, contractsDiff }) {
  const paths = contractPaths(contractsMd);
  const touched = changedFiles.filter((f) => matchesContract(f, paths));
  if (touched.length === 0) return [];
  // The changelog row must be added in the diff of CONTRACTS.md itself; a diff that only
  // shows context lines doesn't count.
  if (addedChangelogRows(contractsDiff ?? '').length > 0) return [];
  return [
    `contract files changed without a new docs/CONTRACTS.md changelog row: ${touched.join(', ')}`,
  ];
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' });
}

function resolveBase(argBase) {
  if (argBase) return argBase;
  if (process.env.GITHUB_BASE_REF) return `origin/${process.env.GITHUB_BASE_REF}`;
  try {
    git(['rev-parse', '--verify', '--quiet', 'origin/main']);
    return 'origin/main';
  } catch {
    return null;
  }
}

function main() {
  const i = process.argv.indexOf('--base');
  const base = resolveBase(i > -1 ? process.argv[i + 1] : undefined);
  if (!base) {
    console.log('check-contracts: no base branch to compare with; skipped.');
    return;
  }
  const mergeBase = git(['merge-base', base, 'HEAD']).trim();
  // Committed changes since the merge base plus anything uncommitted in the working tree.
  const changed = new Set(
    [
      ...git(['diff', '--name-only', mergeBase, 'HEAD']).split('\n'),
      ...git(['diff', '--name-only', 'HEAD']).split('\n'),
    ].filter(Boolean),
  );
  const contractsMd = readFileSync('docs/CONTRACTS.md', 'utf8');
  // Whole-file context: the "## Changelog" heading must appear in the diff for a new row to be
  // recognised, and with git's default 3 lines it is out of reach once the table has rows.
  const contractsDiff = git(['diff', '--unified=100000', mergeBase, '--', 'docs/CONTRACTS.md']);
  const problems = checkContracts({ changedFiles: [...changed], contractsMd, contractsDiff });
  if (problems.length) {
    console.error(`check-contracts FAILED:\n- ${problems.join('\n- ')}\nOnly the integration-owner agent changes contracts (docs/CONTRACTS.md).`);
    process.exit(1);
  }
  console.log(`check-contracts OK (compared with ${base}).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
