#!/usr/bin/env node
// Dependency and native-module allowlists (A36, PLAN §11.5, §13.8, threat assessment §6.1).
// Fails on: a direct dependency not on scripts/allowlists/dependencies.json; a native module not
// on scripts/allowlists/native-modules.json; expo-updates anywhere; a known-bad transitive package
// in the lockfile (what `npm explain` would show).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Never allowed, at any depth, whatever an allowlist says (S2, A17, A46).
export const BANNED = [
  /^expo-updates$/,
  /^react-native-webview$/,
  /^expo-web-browser$/,
  /^expo-notifications$/,
  /^expo-tracking-transparency$/,
  /^expo-insights$/,
  /^@sentry\//,
  /^sentry-/,
  /^@react-native-firebase\//,
  /^firebase$/,
  /^@segment\//,
  /^mixpanel/,
  /^@amplitude\//,
  /^posthog/,
  /^@bugsnag\//,
  /^bugsnag/,
  /^@datadog\//,
  /^react-native-google-mobile-ads$/,
  /^react-native-fbsdk/,
  /^appcenter/,
];

// Advisories the plan names (§13.8): absent, or at a fixed version.
// @react-native-community/cli-server-api: fixed in 20.0.0, 19.1.2 and 18.0.1.
const CLI_SERVER_API_FIXED = { 18: [18, 0, 1], 19: [19, 1, 2], 20: [20, 0, 0] };
// esbuild <= 0.24.2: development server reads cross-origin requests (GHSA-67mh-4wv8-2f99).
const ESBUILD_FIXED = [0, 25, 0];

const parse = (v) => v.split(/[.+-]/).slice(0, 3).map(Number);
const lt = (a, b) => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
};
const pkgName = (lockPath) => lockPath.slice(lockPath.lastIndexOf('node_modules/') + 'node_modules/'.length);

export function checkDirect(pkg, allow) {
  const problems = [];
  for (const section of ['dependencies', 'devDependencies']) {
    for (const [name, version] of Object.entries(pkg[section] ?? {})) {
      if (!(name in (allow[section] ?? {}))) problems.push(`${section}: ${name} is not on scripts/allowlists/dependencies.json`);
      if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)) problems.push(`${section}: ${name}@${version} is not an exact pin`);
    }
  }
  for (const section of ['optionalDependencies', 'peerDependencies', 'bundleDependencies']) {
    if (pkg[section] && Object.keys(pkg[section]).length) problems.push(`package.json has ${section}; not expected`);
  }
  return problems;
}

export function checkLockPackages(lock) {
  const problems = [];
  const warnings = [];
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    if (path === '') continue;
    const name = entry.name ?? pkgName(path);
    const v = entry.version ?? '0.0.0';
    if (BANNED.some((re) => re.test(name))) problems.push(`banned package installed: ${name}@${v} (${path})`);
    if (name === 'react-server-dom-webpack') problems.push(`react-server-dom-webpack installed (${path})`);
    if (name === '@react-native-community/cli-server-api') {
      const fixed = CLI_SERVER_API_FIXED[parse(v)[0]];
      if (!fixed || lt(parse(v), fixed)) problems.push(`@react-native-community/cli-server-api@${v} is below a fixed version`);
    }
    if (name === 'esbuild' && lt(parse(v), ESBUILD_FIXED)) {
      const msg = `esbuild@${v} (GHSA-67mh-4wv8-2f99) at ${path}`;
      // Dev-only copies (drizzle-kit's loader) never run a dev server here; runtime copies fail.
      if (entry.dev) warnings.push(`${msg}: dev-only, accepted`);
      else problems.push(`${msg}: in the runtime tree`);
    }
  }
  return { problems, warnings };
}

/** Packages that autolink native code, at any depth: [{ name, path }]. */
export function findNativeModules(nodeModules) {
  const out = new Map();
  const visit = (dir, depth) => {
    if (depth > 6 || !existsSync(dir)) return;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory() || e.name.startsWith('.')) continue;
      const p = join(dir, e.name);
      if (e.name.startsWith('@')) {
        visit(p, depth);
        continue;
      }
      const pj = join(p, 'package.json');
      if (!existsSync(pj)) continue;
      const files = readdirSync(p);
      const isNative =
        files.includes('expo-module.config.json') ||
        existsSync(join(p, 'android', 'build.gradle')) ||
        existsSync(join(p, 'android', 'build.gradle.kts')) ||
        files.some((f) => f.endsWith('.podspec'));
      if (isNative) out.set(JSON.parse(readFileSync(pj, 'utf8')).name, p);
      visit(join(p, 'node_modules'), depth + 1);
    }
  };
  visit(nodeModules, 0);
  return [...out.entries()].map(([name, path]) => ({ name, path })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Local Expo modules in `modules/<dir>` (autolinked without a package.json), named `modules/<dir>`. */
export function findLocalModules(modulesDir) {
  if (!existsSync(modulesDir)) return [];
  return readdirSync(modulesDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && existsSync(join(modulesDir, e.name, 'expo-module.config.json')))
    .map((e) => ({ name: `modules/${e.name}`, path: join(modulesDir, e.name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Every local module must be on the allowlist's `localModules` (§11.5, human review). */
export function checkLocal(found, allow) {
  const listed = allow.localModules ?? {};
  return found.filter(({ name }) => !(name in listed)).map(({ name, path }) => `local native module not on scripts/allowlists/native-modules.json localModules: ${name} (${path})`);
}

export function checkNative(found, allow) {
  const problems = [];
  for (const { name, path } of found) {
    if (BANNED.some((re) => re.test(name))) problems.push(`banned native module: ${name} (${path})`);
    else if (!(name in allow.modules)) problems.push(`native module not on scripts/allowlists/native-modules.json: ${name} (${path})`);
  }
  return problems;
}

function main() {
  const root = process.cwd();
  const read = (f) => JSON.parse(readFileSync(join(root, f), 'utf8'));
  const problems = [
    ...checkDirect(read('package.json'), read('scripts/allowlists/dependencies.json')),
  ];
  const { problems: lockProblems, warnings } = checkLockPackages(read('package-lock.json'));
  problems.push(...lockProblems);
  if (existsSync(join(root, 'node_modules'))) {
    problems.push(...checkNative(findNativeModules(join(root, 'node_modules')), read('scripts/allowlists/native-modules.json')));
  } else {
    problems.push('node_modules missing: run `npm ci` first (the native-module scan needs it)');
  }
  problems.push(...checkLocal(findLocalModules(join(root, 'modules')), read('scripts/allowlists/native-modules.json')));
  for (const w of warnings) console.log(`check-deps note: ${w}`);
  if (problems.length) {
    console.error(`check-deps FAILED:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log('check-deps OK.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
