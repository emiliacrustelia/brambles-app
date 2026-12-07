#!/usr/bin/env node
// Lockfile lint (A36, threat assessment §6.1): every installed package resolves from
// https://registry.npmjs.org/ and carries a sha512 integrity hash. No git, tarball or file URLs.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REGISTRY = 'https://registry.npmjs.org/';

export function checkLockfile(lock) {
  const problems = [];
  if (lock.lockfileVersion !== 3) problems.push(`lockfileVersion is ${lock.lockfileVersion}, expected 3`);
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    if (path === '') continue; // the project itself
    if (entry.link) {
      problems.push(`${path}: linked package (${entry.resolved})`);
      continue;
    }
    if (entry.inBundle) continue; // shipped inside its parent's tarball, covered by the parent's hash
    if (typeof entry.resolved !== 'string' || !entry.resolved.startsWith(REGISTRY)) {
      problems.push(`${path}: resolved is not ${REGISTRY} (${entry.resolved ?? 'missing'})`);
    }
    if (typeof entry.integrity !== 'string' || !entry.integrity.startsWith('sha512-')) {
      problems.push(`${path}: integrity is not sha512 (${entry.integrity ?? 'missing'})`);
    }
  }
  return problems;
}

function main() {
  const file = process.argv[2] ?? 'package-lock.json';
  const lock = JSON.parse(readFileSync(file, 'utf8'));
  const problems = checkLockfile(lock);
  if (problems.length) {
    console.error(`check-lockfile FAILED (${problems.length}):\n- ${problems.slice(0, 50).join('\n- ')}`);
    process.exit(1);
  }
  console.log(`check-lockfile OK (${Object.keys(lock.packages).length - 1} packages).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
