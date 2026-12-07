#!/usr/bin/env node
// osv-scanner gate (PLAN §6.12, §13.8, threat assessment §6.1): fail on High or Critical
// vulnerabilities in runtime dependencies; report dev-only and lower-severity findings.
//
// Usage: node scripts/osv-gate.mjs <osv-scanner JSON output> [package-lock.json]
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIGH_SCORE = 7.0;

/** name@version -> true when at least one installed copy is outside the dev tree. */
export function runtimeIndex(lock) {
  const index = new Map();
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    if (path === '' || !entry.version) continue;
    const name = entry.name ?? path.slice(path.lastIndexOf('node_modules/') + 13);
    const key = `${name}@${entry.version}`;
    index.set(key, index.get(key) === true || !entry.dev);
  }
  return index;
}

function severityOf(vuln, groups) {
  const group = groups.find((g) => (g.ids ?? []).includes(vuln.id) || (g.aliases ?? []).includes(vuln.id));
  const score = group?.max_severity ? Number(group.max_severity) : NaN;
  const label = String(vuln.database_specific?.severity ?? '').toUpperCase();
  const high = (Number.isFinite(score) && score >= HIGH_SCORE) || label === 'HIGH' || label === 'CRITICAL';
  return { high, text: Number.isFinite(score) ? `CVSS ${score}` : label || 'unknown' };
}

export function gate(osv, lock) {
  const runtime = runtimeIndex(lock);
  const failures = [];
  const notes = [];
  for (const result of osv.results ?? []) {
    for (const pkg of result.packages ?? []) {
      const { name, version, ecosystem } = pkg.package ?? {};
      if (ecosystem && ecosystem !== 'npm') continue;
      const key = `${name}@${version}`;
      // Unknown to the lockfile counts as runtime: fail closed.
      const isRuntime = runtime.get(key) ?? true;
      for (const vuln of pkg.vulnerabilities ?? []) {
        const sev = severityOf(vuln, pkg.groups ?? []);
        const line = `${key} ${vuln.id} (${sev.text}, ${isRuntime ? 'runtime' : 'dev only'})`;
        if (sev.high && isRuntime) failures.push(line);
        else notes.push(line);
      }
    }
  }
  return { failures, notes };
}

function main() {
  const [osvPath, lockPath = 'package-lock.json'] = process.argv.slice(2);
  if (!osvPath) {
    console.error('usage: node scripts/osv-gate.mjs <osv.json> [package-lock.json]');
    process.exit(2);
  }
  const { failures, notes } = gate(JSON.parse(readFileSync(osvPath, 'utf8')), JSON.parse(readFileSync(lockPath, 'utf8')));
  for (const n of notes) console.log(`osv note: ${n}`);
  if (failures.length) {
    console.error(`osv-gate FAILED: High or Critical vulnerabilities in runtime dependencies:\n- ${failures.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`osv-gate OK (${notes.length} lower-severity or dev-only finding${notes.length === 1 ? '' : 's'}).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
