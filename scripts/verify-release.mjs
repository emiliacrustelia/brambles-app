#!/usr/bin/env node
// Release verification gate for built artifacts (PLAN §6.12, §6.13 "Did a dev error sneak into
// production?", §13.8, A44; i4-05). Runs on an APK, an IPA or an unpacked iOS .app, and on the
// autolinking list of the working tree. It adds to `check-permissions.mjs`, which it reuses for
// the permission, manifest, plist and entitlement rules.
//
// Android (APK): permissions equal the allowlist, not debuggable, no cleartext, only the launcher
//   exported, FileProviders not exported, A44 backup attributes (check-permissions.mjs); the JS
//   bundle is Hermes bytecode with no dev markers; no dev-client, expo-updates or analytics, ads
//   or crash SDK strings in dex or native libraries; provenance consistent (package, version,
//   EAS build ID marker).
// iOS (IPA or .app): Info.plist and entitlements rules (check-permissions.mjs); no
//   embedded.mobileprovision in a store build; the same bundle, SDK and provenance checks.
// Known exception: the git SHA marker is empty because the repository uses SHA-256 object names
//   (EAS reports no 7-40 hex SHA-1). It is reported as a note, not a failure.
// Known limit: EXPO_PUBLIC_* values are inlined into the Hermes bytecode, so the E2E flag cannot be
//   found by name in a built bundle that has the flag on. This script finds the name only in
//   un-inlined (development) bundles; the e2e profile is kept out of production by
//   check-e2e-flag.mjs (eas.json) and by the runtime self-check (DEV_FLAG_IN_PROD).
//
// Usage:
//   node scripts/verify-release.mjs --artifact <app.apk|app.ipa|App.app> --profile preview|production|e2e
//        [--store] [--expect-eas-build-id <id>] [--expect-bundle-id <id>] [--aapt2 <path>] [--entitlements <file>]
//   node scripts/verify-release.mjs --autolinking [--podfile-lock ios/Podfile.lock]
//   AAB files are not read (bundletool is needed); convert with bundletool or check the APK set.
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BANNED } from './check-deps.mjs';
import { checkAndroid, checkAndroidBackup, checkIos, findAapt2, isDevProfile, xmltreeToXml } from './check-permissions.mjs';
import { parsePlist } from './lib/plist.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DENYLIST = JSON.parse(readFileSync(join(ROOT, 'scripts', 'allowlists', 'sdk-denylist.json'), 'utf8'));
const HERMES_MAGIC = Buffer.from([0xc6, 0x1f, 0xbc, 0x03]);
const SHA_RE = /^[0-9a-f]{7,40}$/;

/** A release gate: only these profiles are accepted (never development, never a missing value). */
export const RELEASE_PROFILES = ['preview', 'production', 'e2e'];
export const isReleaseProfile = (p) => RELEASE_PROFILES.includes(p);
const badProfile = (profile) => (isReleaseProfile(profile) ? [] : [`--profile must be one of ${RELEASE_PROFILES.join('|')} (got ${profile ?? 'nothing'}); development rules are not a release gate`]);

/** First match of each pattern in `data` (a Buffer), as `{ pattern, sample }`. */
export function scanBuffer(data, patterns) {
  const text = data.toString('latin1');
  const hits = [];
  for (const p of patterns) {
    const m = new RegExp(p).exec(text);
    if (m) hits.push({ pattern: p, sample: m[0].slice(0, 60) });
  }
  return hits;
}

function scanFiles(files, patterns, label) {
  const problems = [];
  for (const f of files) {
    for (const h of scanBuffer(f.data, patterns)) problems.push(`${label} in ${f.path}: /${h.pattern}/ matched "${h.sample}"`);
  }
  return problems;
}

/** File and folder names (frameworks, bundles) of the artifact against path patterns. */
function scanPaths(files, patterns, label) {
  const problems = [];
  for (const f of files) {
    for (const p of patterns) if (new RegExp(p).test(f.path)) problems.push(`${label} file in artifact: ${f.path} (/${p}/)`);
  }
  return problems;
}

const allSdkPatterns = () => Object.entries(DENYLIST.sdks).flatMap(([name, ps]) => ps.map((p) => ({ name, p })));

function scanSdks(files) {
  const problems = [];
  for (const f of files) {
    const text = f.data.toString('latin1');
    for (const { name, p } of allSdkPatterns()) {
      const m = new RegExp(p).exec(text);
      if (m) problems.push(`SDK string (${name}) in ${f.path}: /${p}/ matched "${m[0].slice(0, 60)}"`);
    }
  }
  return problems;
}

/** The JS bundle must be Hermes bytecode and carry no development markers. */
export function checkBundle(bundle, label = 'JS bundle') {
  if (!bundle) return [`${label} not found in the artifact`];
  const problems = [];
  if (!bundle.data.subarray(0, 4).equals(HERMES_MAGIC)) problems.push(`${bundle.path} is not Hermes bytecode (a plain or development bundle)`);
  for (const h of scanBuffer(bundle.data, DENYLIST.devBundle)) {
    problems.push(`development marker in ${bundle.path}: /${h.pattern}/ matched "${h.sample}"`);
  }
  return problems;
}

function metaValue(manifest, name) {
  const re = new RegExp(`<meta-data\\b[^>]*android:name="${name.replace(/\./g, '\\.')}"[^>]*android:value="([^"]*)"`);
  const m = manifest.match(re);
  return m ? m[1] : undefined;
}
const stripV = (v) => (v === undefined ? undefined : v.replace(/^v:/, ''));

/** Common provenance rules. `got` and `config` are plain values; the git SHA exception lives here. */
function provenanceProblems({ got, config, expected, dev }) {
  const problems = [];
  const notes = [];
  if (config.bundleId && got.bundleId !== config.bundleId) problems.push(`bundle ID ${got.bundleId} differs from app config ${config.bundleId}`);
  if (expected.bundleId && got.bundleId !== expected.bundleId) problems.push(`bundle ID ${got.bundleId} differs from expected ${expected.bundleId}`);
  if (config.version && got.version !== config.version) problems.push(`version ${got.version} differs from app config ${config.version}`);
  if (!got.buildNumber || !/^\d+$/.test(String(got.buildNumber)) || Number(got.buildNumber) < 1) problems.push(`build number is not a positive integer (${got.buildNumber})`);
  if (!dev && !got.easBuildId) problems.push('EAS build ID marker is empty in a non-development build');
  if (got.easBuildId && expected.easBuildId && got.easBuildId !== expected.easBuildId) {
    problems.push(`EAS build ID marker ${got.easBuildId} differs from expected ${expected.easBuildId}`);
  }
  if (got.gitSha) {
    if (!SHA_RE.test(got.gitSha)) problems.push(`git SHA marker is not hex (${got.gitSha})`);
    if (expected.gitSha && got.gitSha !== expected.gitSha) problems.push(`git SHA marker ${got.gitSha} differs from expected ${expected.gitSha}`);
  } else if (expected.gitSha) {
    problems.push(`git SHA marker is empty but ${expected.gitSha} was expected`);
  } else {
    notes.push('git SHA marker is empty (documented exception: SHA-256 repository)');
  }
  return { problems, notes };
}

/**
 * `manifest`: merged manifest XML from `xmltreeToXml`. `files`: [{ path, data }] for the whole APK.
 * `appConfig`: parsed `assets/app.config` or null.
 */
export function verifyAndroid({ manifest, files, appConfig, profile, expected = {} }) {
  const dev = isDevProfile(profile);
  const problems = [
    ...badProfile(profile),
    ...checkAndroid({ manifest, profile, merged: true }),
    ...checkAndroidBackup({ manifest }),
  ];
  const native = files.filter((f) => /(^|\/)classes\d*\.dex$/.test(f.path) || /\.so$/.test(f.path));
  if (native.length === 0) problems.push('no dex or native libraries found in the artifact');
  problems.push(...scanSdks(native));
  problems.push(...scanFiles(native, DENYLIST.expoUpdates.android, 'expo-updates'));
  if (!dev) problems.push(...scanFiles(native, DENYLIST.devClient.android, 'dev-client module'));
  if (metaValue(manifest, 'expo.modules.updates.ENABLED') === 'true') problems.push('expo.modules.updates.ENABLED is true');
  const bundle = files.find((f) => f.path === 'assets/index.android.bundle');
  problems.push(...checkBundle(bundle));
  if (bundle) problems.push(...scanSdks([bundle]));

  const dp = metaValue(manifest, 'mathfacts.devPermissions');
  if (dp === undefined) problems.push('mathfacts.devPermissions marker is missing (config plugin did not run)');
  else if ((stripV(dp) === 'true') !== dev) problems.push(`mathfacts.devPermissions is ${stripV(dp)} but profile is ${profile ?? 'development'}`);

  const root = manifest.match(/<manifest\b([^>]*)>/)?.[1] ?? '';
  const pick = (k) => root.match(new RegExp(`${k}="([^"]*)"`))?.[1];
  const prov = provenanceProblems({
    got: {
      bundleId: pick('package'),
      version: pick('android:versionName'),
      buildNumber: pick('android:versionCode'),
      easBuildId: stripV(metaValue(manifest, 'mathfacts.easBuildId')),
      gitSha: stripV(metaValue(manifest, 'mathfacts.gitSha')),
    },
    config: { bundleId: appConfig?.android?.package, version: appConfig?.version },
    expected,
    dev,
  });
  if (!appConfig) problems.push('assets/app.config not found, so the bundle ID cannot be compared');
  problems.push(...prov.problems.map((p) => `provenance: ${p}`));
  return { problems, notes: prov.notes };
}

/** `infoPlist` and `entitlements` are XML plist text. `store` means App Store distribution. */
export function verifyIos({ infoPlist, entitlements, files, hasProvision, appConfig, profile, store, expected = {} }) {
  const dev = isDevProfile(profile);
  const problems = [...badProfile(profile), ...checkIos({ infoPlist, entitlements, profile })];
  if (!entitlements && !dev) {
    problems.push('entitlements were not read; a release gate cannot rely on aps-environment without them (pass --entitlements <file> from `codesign -d --entitlements - --xml`)');
  }
  const notes = [];
  if (hasProvision) {
    if (store) problems.push('embedded.mobileprovision is present in a store build');
    else notes.push('embedded.mobileprovision present (expected for internal and ad hoc builds; must be absent from the App Store build)');
  }
  const native = files.filter((f) => !f.path.includes('.') || /\.dylib$/.test(f.path) || /\/[^/.]+$/.test(f.path));
  if (native.length === 0) problems.push('no executable or framework binaries found in the artifact');
  problems.push(...scanSdks(native));
  problems.push(...scanFiles(native, DENYLIST.expoUpdates.ios, 'expo-updates'));
  if (!dev) problems.push(...scanFiles(native, DENYLIST.devClient.ios, 'dev-client module'));
  problems.push(...scanPaths(files, DENYLIST.expoUpdates.iosPaths, 'expo-updates'));
  if (!dev) problems.push(...scanPaths(files, DENYLIST.devClient.iosPaths, 'dev-client module'));
  const bundle = files.find((f) => basename(f.path) === 'main.jsbundle');
  problems.push(...checkBundle(bundle));
  if (bundle) problems.push(...scanSdks([bundle]));

  const info = parsePlist(infoPlist);
  if (info.MathFactsNativeDiagnostics === undefined) problems.push('MathFactsNativeDiagnostics marker is missing (config plugin did not run)');
  const prov = provenanceProblems({
    got: {
      bundleId: info.CFBundleIdentifier,
      version: info.CFBundleShortVersionString,
      buildNumber: info.CFBundleVersion,
      easBuildId: info.MathFactsEasBuildId,
      gitSha: info.MathFactsGitSha,
    },
    config: { bundleId: appConfig?.ios?.bundleIdentifier, version: appConfig?.version },
    expected,
    dev,
  });
  if (!appConfig) problems.push('app.config not found in the .app, so the bundle ID cannot be compared');
  problems.push(...prov.problems.map((p) => `provenance: ${p}`));
  return { problems, notes: [...notes, ...prov.notes] };
}

// ------------------------------------------------------------ autolinking and Podfile.lock

/** Allowlist names for `expo-modules-autolinking resolve --json` output. */
export function autolinkedNames(resolved) {
  if (!Array.isArray(resolved?.modules) || resolved.modules.length === 0) throw new Error('autolinking list is empty or malformed');
  return resolved.modules.map((m) => {
    const dir = m.projects?.[0]?.sourceDir ?? m.pods?.[0]?.podspecDir ?? '';
    const local = dir.split(sep).join('/').match(/\/modules\/([^/]+)\/(?:android|ios)$/);
    return local && !dir.includes('node_modules') ? `modules/${local[1]}` : m.packageName;
  });
}

/** Package names of `react-native-config --json` (React Native community modules and Expo). */
export function reactNativeConfigNames(config) {
  const names = Object.keys(config?.dependencies ?? {});
  if (names.length === 0) throw new Error('react-native-config dependency list is empty or malformed');
  return names;
}

export function checkAutolinking(names, allow) {
  const problems = [];
  if (!names.includes('expo')) problems.push('autolinking: the list does not contain expo, so it is not trustworthy');
  const listed = { ...allow.modules, ...allow.localModules };
  for (const name of names) {
    if (BANNED.some((re) => re.test(name))) problems.push(`autolinking: banned native module ${name}`);
    else if (!(name in listed)) problems.push(`autolinking: native module not on scripts/allowlists/native-modules.json: ${name}`);
  }
  return problems;
}

/** Pod names of a Podfile.lock against the denylist and the allowlist's Expo and React pods. */
export function checkPodfileLock(text) {
  const problems = [];
  const pods = [...text.matchAll(/^ {2}- ([A-Za-z0-9_+.\-/]+)(?: \(|:)/gm)].map((m) => m[1]);
  for (const pod of pods) {
    if (/^(EXUpdates|ExpoUpdates)$/.test(pod)) problems.push(`Podfile.lock: expo-updates pod ${pod}`);
    if (DENYLIST.pods.some((p) => new RegExp(p).test(pod))) problems.push(`Podfile.lock: SDK pod ${pod}`);
  }
  return problems;
}

// ------------------------------------------------------------ extraction and CLI

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function loadFiles(dir) {
  return walk(dir).map((p) => ({ path: relative(dir, p).split(sep).join('/'), data: readFileSync(p) }));
}

function autolinkingJson(platform) {
  const bin = join(ROOT, 'node_modules', '.bin', 'expo-modules-autolinking');
  return JSON.parse(execFileSync(bin, ['resolve', '--platform', platform, '--json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }));
}

function rnConfigJson(platform) {
  const bin = join(ROOT, 'node_modules', '.bin', 'expo-modules-autolinking');
  return JSON.parse(execFileSync(bin, ['react-native-config', '--platform', platform, '--json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }));
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) args[a.slice(2)] = true;
    else args[a.slice(2)] = argv[++i];
  }
  return args;
}

function finish(title, { problems, notes = [] }) {
  for (const n of notes) console.log(`note: ${n}`);
  if (problems.length) {
    console.error(`verify-release FAILED for ${title}:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`verify-release OK for ${title}.`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.autolinking) {
    const allow = JSON.parse(readFileSync(join(ROOT, 'scripts/allowlists/native-modules.json'), 'utf8'));
    const problems = [];
    for (const platform of ['android', 'ios']) {
      const expoNames = autolinkedNames(autolinkingJson(platform));
      const rnNames = reactNativeConfigNames(rnConfigJson(platform));
      problems.push(...checkAutolinking([...new Set([...expoNames, ...rnNames])], allow));
    }
    const notes = [];
    if (typeof args['podfile-lock'] === 'string') {
      if (existsSync(args['podfile-lock'])) problems.push(...checkPodfileLock(readFileSync(args['podfile-lock'], 'utf8')));
      else problems.push(`${args['podfile-lock']} not found (run \`pod install\` on a Mac first)`);
    }
    return finish('autolinking (android, ios)', { problems, notes });
  }
  const artifact = args.artifact;
  if (typeof artifact !== 'string') {
    console.error('usage: verify-release.mjs --artifact <apk|ipa|.app> --profile preview|production|e2e [--store] [--expect-eas-build-id <id>] [--expect-bundle-id <id>] [--expect-git-sha <sha>] [--aapt2 <path>] [--entitlements <file>]\n       verify-release.mjs --autolinking [--podfile-lock <Podfile.lock>]');
    process.exit(2);
  }
  const profile = typeof args.profile === 'string' ? args.profile : undefined;
  if (!isReleaseProfile(profile)) {
    console.error(badProfile(profile)[0]);
    process.exit(2);
  }
  const expected = { easBuildId: args['expect-eas-build-id'], bundleId: args['expect-bundle-id'], gitSha: args['expect-git-sha'] };
  if (/\.aab$/.test(artifact)) {
    console.error('verify-release: AAB needs bundletool, which is not installed. Build an APK set with bundletool and verify the universal APK, or run this on the APK from the same build.');
    process.exit(2);
  }
  let tmp;
  try {
    let dir = artifact;
    if (!statSync(artifact).isDirectory()) {
      tmp = mkdtempSync(join(tmpdir(), 'verify-release-'));
      execFileSync('unzip', ['-q', '-o', artifact, '-d', tmp]);
      dir = tmp;
    }
    if (/\.apk$/.test(artifact)) {
      const aapt2 = typeof args.aapt2 === 'string' ? args.aapt2 : findAapt2();
      if (!aapt2) throw new Error('aapt2 not found (pass --aapt2 <path>)');
      const manifest = xmltreeToXml(execFileSync(aapt2, ['dump', 'xmltree', '--file', 'AndroidManifest.xml', artifact], { encoding: 'utf8', maxBuffer: 1 << 26 }));
      const files = loadFiles(dir);
      const cfg = files.find((f) => f.path === 'assets/app.config');
      return finish(`${artifact} (profile ${profile})`, verifyAndroid({ manifest, files, appConfig: cfg ? JSON.parse(cfg.data.toString('utf8')) : null, profile, expected }));
    }
    const appDir = /\.app$/.test(artifact) ? dir : join(dir, 'Payload', readdirSync(join(dir, 'Payload')).find((e) => e.endsWith('.app')));
    const files = loadFiles(appDir);
    const plist = join(appDir, 'Info.plist');
    let infoPlist = readFileSync(plist, 'latin1');
    if (infoPlist.startsWith('bplist')) infoPlist = execFileSync('plutil', ['-convert', 'xml1', '-o', '-', plist], { encoding: 'utf8' });
    let entitlements;
    if (typeof args.entitlements === 'string') entitlements = readFileSync(args.entitlements, 'utf8');
    else {
      try {
        entitlements = execFileSync('codesign', ['-d', '--entitlements', '-', '--xml', appDir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
        if (!entitlements.includes('<plist')) entitlements = undefined;
      } catch {
        entitlements = undefined;
      }
    }
    const cfg = files.find((f) => basename(f.path) === 'app.config');
    const result = verifyIos({
      infoPlist,
      entitlements,
      files,
      hasProvision: existsSync(join(appDir, 'embedded.mobileprovision')),
      appConfig: cfg ? JSON.parse(cfg.data.toString('utf8')) : null,
      profile,
      store: args.store === true || profile === 'production',
      expected,
    });
    return finish(`${artifact} (profile ${profile})`, result);
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
