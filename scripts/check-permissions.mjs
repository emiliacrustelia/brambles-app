#!/usr/bin/env node
// Permission and native-config allowlist (A38, PLAN §6.12, §13.8, threat assessment §6.2).
//
// Runs on `npx expo prebuild --clean --no-install` output, and on a built APK (`--apk`), whose
// merged manifest is read with the Android SDK's aapt2 (A44 build verification, step 07). Android: the effective permission set (app manifest plus the manifests
// of autolinked native libraries, minus tools:node="remove") must equal the allowlist; not
// debuggable; no cleartext; only the launcher activity exported; FileProviders not exported.
// Backups (A44): `allowBackup="true"` with both rule references (`dataExtractionRules` for
// Android 12+, `fullBackupContent` for 11 and lower); on a prebuild, both rule files must include
// only the SQLite folder, with client-side encryption for cloud backup.
// iOS: no NS*UsageDescription, UIBackgroundModes, CADisableMinimumFrameDuration,
// NSAllowsArbitraryLoads or file-sharing keys; entitlements without iCloud, app groups, push or
// associated domains.
//
// Usage: node scripts/check-permissions.mjs [--profile development|preview|production]
//          [--android <AndroidManifest.xml>] [--ios <Info.plist>] [--entitlements <file>]
//          [--xcode-project <project.pbxproj>]
//          [--libraries <dir with native module folders, default node_modules>] [--no-libraries]
//        node scripts/check-permissions.mjs --profile preview --apk <app.apk> [--aapt2 <path>]
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePlist } from './lib/plist.mjs';

export const DEV_PROFILES = new Set(['development', 'development-simulator']);

export function isDevProfile(profile) {
  return profile === undefined || DEV_PROFILES.has(profile);
}

// ---------------------------------------------------------------- Android

const ALWAYS_ALLOWED = ['android.permission.VIBRATE'];
const DEV_ONLY = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.ACCESS_WIFI_STATE',
  // React Native's development overlay; blocked in every other profile by app.config.ts.
  'android.permission.SYSTEM_ALERT_WINDOW',
];

function attrs(tagText) {
  const out = {};
  for (const m of tagText.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}

/** Only folder an Android backup may include (expo-sqlite's database folder, A44). */
export const BACKUP_INCLUDE_PATH = 'SQLite/';

/**
 * Problems in one backup-rules file (A44). An include list is required: without a `<cloud-backup>`
 * or `<device-transfer>` section (Android 12+), or with an empty `<full-backup-content>`, Android
 * backs up every file. Each include must be `domain="file" path="SQLite/"`; cloud and pre-12
 * backups must require `clientSideEncryption`. Excludes are allowed (they only narrow).
 */
export function checkBackupRulesXml(label, xml) {
  const problems = [];
  const sections =
    label === 'data_extraction_rules.xml'
      ? [
          ['cloud-backup', true],
          ['device-transfer', false],
        ]
      : [['full-backup-content', true]];
  for (const [tag, encrypted] of sections) {
    const m = xml.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`));
    if (!m) {
      problems.push(`${label}: <${tag}> is missing, so Android would back up every file`);
      continue;
    }
    const includes = [...m[1].matchAll(/<include\b([^>]*?)\/?>/g)].map((i) => attrs(i[1]));
    if (includes.length === 0) problems.push(`${label}: <${tag}> has no <include>, so Android would back up every file`);
    for (const a of includes) {
      if (a.domain !== 'file' || a.path !== BACKUP_INCLUDE_PATH) {
        problems.push(`${label}: <${tag}> includes ${a.domain ?? '?'}:${a.path ?? '(everything)'}; only file:${BACKUP_INCLUDE_PATH} is allowed`);
      }
      if (encrypted && !(a.requireFlags ?? '').split('|').includes('clientSideEncryption')) {
        problems.push(`${label}: <${tag}> include ${a.path ?? ''} does not require clientSideEncryption`);
      }
    }
  }
  return problems;
}

/**
 * Backup settings (A44). `manifest` is a prebuild or merged manifest; in an APK the rule references
 * are resource ids (`@0x7f…`), so only their presence is checked. `rules` (prebuild only) maps
 * `data_extraction_rules.xml` and `backup_rules.xml` to their text, or to undefined when missing.
 */
export function checkAndroidBackup({ manifest, rules }) {
  const problems = [];
  const app = manifest.match(/<application\b([^>]*)>/);
  const a = app ? attrs(app[1]) : {};
  if (a['android:allowBackup'] !== 'true') {
    problems.push(`android:allowBackup is ${a['android:allowBackup'] ?? 'not set'}; A44 wants "true", limited by the backup rules`);
  }
  for (const key of ['android:dataExtractionRules', 'android:fullBackupContent']) {
    if (!(a[key] ?? '').startsWith('@')) problems.push(`${key} is missing (A44 backup rules)`);
  }
  for (const [label, xml] of Object.entries(rules ?? {})) {
    if (xml === undefined) problems.push(`${label} not found next to the manifest (res/xml)`);
    else problems.push(...checkBackupRulesXml(label, xml));
  }
  return problems;
}

/** uses-permission entries of one manifest: [{ name, removed }]. */
export function manifestPermissions(xml) {
  const out = [];
  for (const m of xml.matchAll(/<uses-permission(?:-sdk-23)?\b([^>]*?)\/?>/g)) {
    const a = attrs(m[1]);
    if (a['android:name']) out.push({ name: a['android:name'], removed: a['tools:node'] === 'remove' });
  }
  return out;
}

function isAllowedPermission(name, dev) {
  if (ALWAYS_ALLOWED.includes(name)) return true;
  // AndroidX core adds `<applicationId>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` at merge time.
  if (/^[\w.]+\.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION$/.test(name)) return true;
  return dev && DEV_ONLY.includes(name);
}

/**
 * `merged`: the manifest is a build's final merged manifest (from an APK), so libraries are
 * already folded in and `tools:node="remove"` entries are already gone. AD_ID must then be absent
 * rather than marked for removal.
 */
export function checkAndroid({ manifest, libraryManifests = [], profile, merged = false }) {
  const problems = [];
  const dev = isDevProfile(profile);
  const own = manifestPermissions(manifest);
  const removed = new Set(own.filter((p) => p.removed).map((p) => p.name));
  const effective = new Set(own.filter((p) => !p.removed).map((p) => p.name));
  for (const lib of libraryManifests) {
    for (const p of manifestPermissions(lib.xml)) {
      if (!p.removed && !removed.has(p.name)) effective.add(p.name);
    }
  }
  if (merged) {
    if (effective.has('com.google.android.gms.permission.AD_ID')) {
      problems.push('AD_ID is present in the built manifest');
    }
  } else if (!removed.has('com.google.android.gms.permission.AD_ID')) {
    problems.push('AD_ID is not blocked (tools:node="remove" missing for com.google.android.gms.permission.AD_ID)');
  }
  for (const name of [...effective].sort()) {
    if (!isAllowedPermission(name, dev)) problems.push(`permission not on the allowlist: ${name}`);
  }

  const app = manifest.match(/<application\b([^>]*)>/);
  const appAttrs = app ? attrs(app[1]) : {};
  if (appAttrs['android:debuggable'] === 'true') problems.push('android:debuggable="true"');
  if (appAttrs['android:usesCleartextTraffic'] === 'true') problems.push('android:usesCleartextTraffic="true"');
  if (appAttrs['android:networkSecurityConfig']) {
    problems.push(`networkSecurityConfig set (${appAttrs['android:networkSecurityConfig']}): review for cleartext`);
  }

  for (const m of manifest.matchAll(/<(activity|activity-alias|service|receiver|provider)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g)) {
    const [, kind, attrText, body = ''] = m;
    const a = attrs(attrText);
    const name = a['android:name'] ?? '(unnamed)';
    if (kind === 'provider' && a['android:exported'] !== 'false' && /FileProvider/.test(name + attrText)) {
      problems.push(`FileProvider ${name} is not exported="false"`);
      continue;
    }
    if (a['android:exported'] !== 'true') continue;
    // AndroidX ProfileInstallReceiver is exported but guarded by DUMP, a permission only the
    // system and the adb shell hold (developer decision, step 07). Nothing else gets this pass.
    if (a['android:permission'] === 'android.permission.DUMP') continue;
    const launcher =
      kind === 'activity' &&
      /android\.intent\.action\.MAIN/.test(body) &&
      /android\.intent\.category\.LAUNCHER/.test(body);
    if (!launcher) problems.push(`exported ${kind} other than the launcher activity: ${name}`);
  }
  if (!dev) {
    for (const m of manifest.matchAll(/android:scheme="(exp\+[^"]*)"/g)) {
      problems.push(`development scheme in a non-development build: ${m[1]}`);
    }
  }
  return problems;
}

// ---------------------------------------------------------------- iOS

const BANNED_ENTITLEMENT = [
  /^com\.apple\.developer\.icloud-/,
  /^com\.apple\.developer\.ubiquity-/,
  /^com\.apple\.security\.application-groups$/,
  /^aps-environment$/,
  /^com\.apple\.developer\.associated-domains$/,
];
// The dev client discovers Metro on the local network; these keys are allowed in development.
const DEV_ONLY_PLIST_KEYS = new Set(['NSLocalNetworkUsageDescription', 'NSBonjourServices']);
// expo-dev-launcher adds a build phase that deletes its own two keys from release builds. On
// prebuild output (where the Xcode project is available) those exact entries are accepted when
// the phase is present; a built IPA has no project file and is checked strictly.
export const DEV_LAUNCHER_STRIP_PHASE = '[Expo Dev Launcher] Strip Local Network Keys for Release';

function strippedByDevLauncher(key, value) {
  if (key === 'NSBonjourServices') {
    return Array.isArray(value) && value.every((s) => String(s).toLowerCase().replace(/\.$/, '') === '_expo._tcp');
  }
  return key === 'NSLocalNetworkUsageDescription' && /^Expo Dev Launcher /.test(String(value));
}

export function checkIos({ infoPlist, entitlements, profile, xcodeProject }) {
  const problems = [];
  const dev = isDevProfile(profile);
  const stripPhase = typeof xcodeProject === 'string' && xcodeProject.includes(DEV_LAUNCHER_STRIP_PHASE);
  const info = parsePlist(infoPlist);
  for (const key of Object.keys(info).sort()) {
    if (DEV_ONLY_PLIST_KEYS.has(key) && (dev || (stripPhase && strippedByDevLauncher(key, info[key])))) continue;
    if (/^NS\w*UsageDescription$/.test(key)) problems.push(`Info.plist has ${key}`);
    if (key === 'NSBonjourServices') problems.push('Info.plist has NSBonjourServices');
  }
  if (!dev) {
    const schemes = (info.CFBundleURLTypes ?? []).flatMap((t) => t.CFBundleURLSchemes ?? []);
    for (const s of schemes) if (/^exp\+/.test(s)) problems.push(`development scheme in a non-development build: ${s}`);
  }
  if ('UIBackgroundModes' in info) problems.push(`Info.plist has UIBackgroundModes (${JSON.stringify(info.UIBackgroundModes)})`);
  // A32: no high-refresh opt-in. Expo's prebuild template adds the iPhone variant
  // CADisableMinimumFrameDurationOnPhone; plugins/withMathFactsNative.js removes it.
  for (const key of Object.keys(info)) {
    if (key.startsWith('CADisableMinimumFrameDuration')) problems.push(`Info.plist has ${key}`);
  }
  if (info.UIFileSharingEnabled === true) problems.push('Info.plist has UIFileSharingEnabled');
  if (info.LSSupportsOpeningDocumentsInPlace === true) problems.push('Info.plist has LSSupportsOpeningDocumentsInPlace');
  const ats = info.NSAppTransportSecurity ?? {};
  if (ats.NSAllowsArbitraryLoads === true) problems.push('NSAppTransportSecurity.NSAllowsArbitraryLoads is true');
  if (info.ITSAppUsesNonExemptEncryption !== false) problems.push('ITSAppUsesNonExemptEncryption is not false');

  if (entitlements) {
    const ent = parsePlist(entitlements);
    for (const key of Object.keys(ent).sort()) {
      if (BANNED_ENTITLEMENT.some((re) => re.test(key))) problems.push(`entitlement not allowed: ${key}`);
    }
  }
  return problems;
}

// ---------------------------------------------------------------- APK (aapt2)

/** aapt2 prints booleans as `true`/`false` or as a typed value `(type 0x12)0xffffffff`. */
function aaptValue(raw) {
  const quoted = raw.match(/^"((?:[^"\\]|\\.)*)"/);
  if (quoted) return quoted[1];
  const typed = raw.match(/^\(type 0x12\)0x([0-9a-f]+)/i);
  if (typed) return /^0+$/.test(typed[1]) ? 'false' : 'true';
  return raw.split(/\s/)[0];
}

/**
 * Turns `aapt2 dump xmltree --file AndroidManifest.xml <apk>` output into plain XML that
 * `checkAndroid` reads. Attribute names become `android:<name>` for the Android namespace.
 */
export function xmltreeToXml(text) {
  const out = [];
  const open = []; // [indent, tag]
  let pending = null; // { indent, tag, attrs }
  const flush = () => {
    if (!pending) return;
    out.push(`<${pending.tag}${pending.attrs.map(([k, v]) => ` ${k}="${v.replace(/"/g, '&quot;')}"`).join('')}>`);
    open.push([pending.indent, pending.tag]);
    pending = null;
  };
  const closeTo = (indent) => {
    while (open.length && open[open.length - 1][0] >= indent) out.push(`</${open.pop()[1]}>`);
  };
  for (const line of text.split('\n')) {
    const m = line.match(/^(\s*)([EA]): (.*)$/);
    if (!m) continue;
    const indent = m[1].length;
    if (m[2] === 'E') {
      flush();
      closeTo(indent);
      pending = { indent, tag: m[3].split(' ')[0], attrs: [] };
    } else if (pending) {
      const a = m[3].match(/^(?:(http:\/\/schemas\.android\.com\/apk\/res\/android|[^:=(]+):)?([\w.-]+)(?:\(0x[0-9a-f]+\))?=(.*)$/i);
      if (!a) continue;
      const prefix = a[1] === 'http://schemas.android.com/apk/res/android' ? 'android:' : a[1] ? `${a[1]}:` : '';
      pending.attrs.push([prefix + a[2], aaptValue(a[3])]);
    }
  }
  flush();
  closeTo(-1);
  return out.join('\n');
}

/** The newest aapt2 in the Android SDK (ANDROID_HOME, ANDROID_SDK_ROOT or ~/Library/Android/sdk). */
export function findAapt2(env = process.env) {
  const sdk = env.ANDROID_HOME ?? env.ANDROID_SDK_ROOT ?? join(homedir(), 'Library', 'Android', 'sdk');
  const tools = join(sdk, 'build-tools');
  if (!existsSync(tools)) return null;
  const versions = readdirSync(tools).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  for (const v of versions.reverse()) {
    const p = join(tools, v, 'aapt2');
    if (existsSync(p)) return p;
  }
  return null;
}

// ---------------------------------------------------------------- CLI

/** Android manifests of autolinked native modules under `dir` (top level and scoped). */
export function findLibraryManifests(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  const visit = (pkgDir, name) => {
    const m = join(pkgDir, 'android', 'src', 'main', 'AndroidManifest.xml');
    if (existsSync(m)) out.push({ name, xml: readFileSync(m, 'utf8') });
  };
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (!statSync(p).isDirectory()) continue;
    if (e.startsWith('@')) {
      for (const s of readdirSync(p)) visit(join(p, s), `${e}/${s}`);
    } else if (!e.startsWith('.')) {
      visit(p, e);
    }
  }
  return out;
}

function findIosApp(iosDir) {
  if (!existsSync(iosDir)) return {};
  for (const e of readdirSync(iosDir)) {
    const info = join(iosDir, e, 'Info.plist');
    if (existsSync(info) && !e.endsWith('Tests') && e !== 'Pods') {
      const ent = readdirSync(join(iosDir, e)).find((f) => f.endsWith('.entitlements'));
      const proj = readdirSync(iosDir).find((f) => f.endsWith('.xcodeproj'));
      return {
        info,
        entitlements: ent ? join(iosDir, e, ent) : undefined,
        xcodeProject: proj ? join(iosDir, proj, 'project.pbxproj') : undefined,
      };
    }
  }
  return {};
}

function parseArgs(argv) {
  const args = { libraries: 'node_modules' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-libraries') args.libraries = null;
    else if (a.startsWith('--')) args[a.slice(2)] = argv[++i];
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const profile = args.profile ?? process.env.EAS_BUILD_PROFILE;
  const androidPath = args.android ?? 'android/app/src/main/AndroidManifest.xml';
  const ios = args.ios
    ? { info: args.ios, entitlements: args.entitlements, xcodeProject: args['xcode-project'] }
    : findIosApp('ios');
  let checked = 0;
  const problems = [];

  if (args.apk) {
    const aapt2 = args.aapt2 ?? findAapt2();
    if (!aapt2) {
      console.error('check-permissions: aapt2 not found. Install Android SDK build-tools or pass --aapt2 <path>.');
      process.exit(1);
    }
    const tree = execFileSync(aapt2, ['dump', 'xmltree', '--file', 'AndroidManifest.xml', args.apk], { encoding: 'utf8' });
    const merged = xmltreeToXml(tree);
    for (const p of checkAndroid({ manifest: merged, profile, merged: true })) problems.push(`apk: ${p}`);
    for (const p of checkAndroidBackup({ manifest: merged })) problems.push(`apk: ${p}`);
    const label = profile ?? 'development (no EAS_BUILD_PROFILE)';
    if (problems.length) {
      console.error(`check-permissions FAILED for ${args.apk} (profile ${label}):\n- ${problems.join('\n- ')}`);
      process.exit(1);
    }
    console.log(`check-permissions OK for ${args.apk} (profile ${label}, merged manifest).`);
    return;
  }

  if (existsSync(androidPath)) {
    checked++;
    const libraryManifests = args.libraries ? findLibraryManifests(resolve(args.libraries)) : [];
    const androidManifest = readFileSync(androidPath, 'utf8');
    for (const p of checkAndroid({ manifest: androidManifest, libraryManifests, profile })) {
      problems.push(`android: ${p}`);
    }
    const xmlDir = join(dirname(androidPath), 'res', 'xml');
    const readRules = (f) => (existsSync(join(xmlDir, f)) ? readFileSync(join(xmlDir, f), 'utf8') : undefined);
    const rules = { 'data_extraction_rules.xml': readRules('data_extraction_rules.xml'), 'backup_rules.xml': readRules('backup_rules.xml') };
    for (const p of checkAndroidBackup({ manifest: androidManifest, rules })) problems.push(`android: ${p}`);
  }
  if (ios.info && existsSync(ios.info)) {
    checked++;
    const entitlements = ios.entitlements && existsSync(ios.entitlements) ? readFileSync(ios.entitlements, 'utf8') : undefined;
    const xcodeProject = ios.xcodeProject && existsSync(ios.xcodeProject) ? readFileSync(ios.xcodeProject, 'utf8') : undefined;
    for (const p of checkIos({ infoPlist: readFileSync(ios.info, 'utf8'), entitlements, profile, xcodeProject })) {
      problems.push(`ios: ${p}`);
    }
  }

  if (checked === 0) {
    console.error('check-permissions: nothing to check. Run `npx expo prebuild --clean --no-install` first.');
    process.exit(1);
  }
  const label = profile ?? 'development (no EAS_BUILD_PROFILE)';
  if (problems.length) {
    console.error(`check-permissions FAILED for profile ${label}:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`check-permissions OK for profile ${label} (${checked} platform${checked > 1 ? 's' : ''}).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
