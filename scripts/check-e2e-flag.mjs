#!/usr/bin/env node
// E2E flag guard (PLAN §14.3, §11.5; i4-03): EXPO_PUBLIC_E2E=1 turns on the fixed game seed and the
// fixed gate numbers, so it must exist only in the `e2e` EAS profile and be read only in the few
// files that implement them (plus the startup self-check). It never affects time: there is no time
// scale and the clocks never read it (C8 v7, developer decision 2026-12-13). Checks:
//   1. eas.json: after resolving `extends`, no profile except `e2e` sets EXPO_PUBLIC_E2E; `e2e`
//      sets it to "1", is not a development client, and has no `submit` entry.
//   2. Nothing in app.config.ts or package.json sets or mentions it.
//   3. Under src/ and app/, only the allowlisted files (and tests) mention it; src/engine never does.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const FLAG = 'EXPO_PUBLIC_E2E';

export const ALLOWED_SOURCES = [
  'src/features/setup/saveAndStart.ts',
  'src/features/gate/challenge.ts',
  'src/diagnostics/environment.ts',
];

/** Effective `env` of a build profile, following `extends` (child overrides parent). */
export function effectiveEnv(build, name, seen = new Set()) {
  if (seen.has(name)) return {};
  seen.add(name);
  const profile = build?.[name];
  if (!profile) return {};
  const parent = typeof profile.extends === 'string' ? effectiveEnv(build, profile.extends, seen) : {};
  return { ...parent, ...(profile.env ?? {}) };
}

function effectiveField(build, name, field, seen = new Set()) {
  if (seen.has(name)) return undefined;
  seen.add(name);
  const profile = build?.[name];
  if (!profile) return undefined;
  if (profile[field] !== undefined) return profile[field];
  return typeof profile.extends === 'string' ? effectiveField(build, profile.extends, field, seen) : undefined;
}

export function checkEasJson(eas) {
  const problems = [];
  const build = eas?.build ?? {};
  for (const name of Object.keys(build)) {
    const env = effectiveEnv(build, name);
    if (name === 'e2e') {
      if (env[FLAG] !== '1') problems.push(`eas.json: profile e2e must set ${FLAG} to "1"`);
      if (effectiveField(build, name, 'developmentClient') === true) problems.push('eas.json: profile e2e must not be a development client');
      if (env.EXPO_PUBLIC_BUILD_PROFILE !== 'e2e') problems.push('eas.json: profile e2e must set EXPO_PUBLIC_BUILD_PROFILE to "e2e"');
    } else if (FLAG in env) {
      problems.push(`eas.json: profile ${name} sets ${FLAG} (only e2e may)`);
    }
  }
  if (!build.e2e) problems.push('eas.json: profile e2e is missing');
  if (eas?.submit && 'e2e' in eas.submit) problems.push('eas.json: profile e2e must not be submitted to a store');
  return problems;
}

export function checkSourceMention(relPath, text) {
  if (!text.includes(FLAG)) return [];
  const p = relPath.split(sep).join('/');
  if (p.startsWith('src/engine/')) return [`${p}: the engine must never see ${FLAG}`];
  if (/\.test\.[tj]sx?$/.test(p)) return [];
  if (ALLOWED_SOURCES.includes(p)) return [];
  return [`${p}: mentions ${FLAG} but is not on the allowlist (scripts/check-e2e-flag.mjs)`];
}

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(e.name)) out.push(p);
  }
  return out;
}

export function run(root) {
  const problems = [];
  problems.push(...checkEasJson(JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8'))));
  for (const f of ['app.config.ts', 'package.json']) {
    if (existsSync(join(root, f)) && readFileSync(join(root, f), 'utf8').includes(FLAG)) problems.push(`${f}: must not mention ${FLAG}`);
  }
  for (const dir of ['src', 'app']) {
    for (const file of walk(join(root, dir))) {
      problems.push(...checkSourceMention(relative(root, file), readFileSync(file, 'utf8')));
    }
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = run(resolve(fileURLToPath(import.meta.url), '..', '..'));
  if (problems.length > 0) {
    process.stderr.write(`check-e2e-flag FAILED:\n- ${problems.join('\n- ')}\n`);
    process.exit(1);
  }
  process.stdout.write(`check-e2e-flag OK: ${FLAG} only in the e2e profile and ${ALLOWED_SOURCES.length} allowlisted files.\n`);
}
