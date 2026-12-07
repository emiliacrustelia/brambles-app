---
name: inc1-01-bootstrap-p0
description: Increment 1, day 1. Scaffold the Expo SDK 58 TypeScript app in this repo with supply-chain hardening (.npmrc first), exact pins, the permission allowlist check, lint bans, CI with all required checks, stub routes, and the first EAS development build.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# 01 · Bootstrap and P0 hardening (Increment 1, day 1)

## Goal

By the end of the day: a scaffolded Expo SDK 58 app at the repository root that installs with scripts disabled, passes typecheck, lint, Jest, SQL-test and dependency-audit jobs in CI (all required to merge), proves the permission allowlist on its native config, has every route stubbed, and has a development build on an Android phone (iOS as soon as Apple enrollment and device registration allow).

## Read first (use `docs/PLAN-INDEX.md` for line numbers; read only these ranges)

- PLAN §6.2 Versions, §6.3 Project structure, §6.12 Build, release and CI (all of it), §11.5 Engineering guards.
- PLAN §13.6 actions 1–4 and §13.8 first two bullets; `docs/threat-assessment.md` §4.5 (the `.npmrc`) and §6.1–§6.2 (dependency and native-config checks).
- PLAN §14.3 "Security" bullet (fixture tests for the permission check).
- `docs/DEPENDENCY-POLICY.md`, `docs/ACCOUNTS.md`, `CLAUDE.md`.

## Inputs and dependencies

- `/inc1-00-preflight-human-checklist` started; Node and npm meet the minimums (npm 11.10+).
- The folder is a git repository with the kit committed (`git status` clean). If not, stop and ask the human to run `git init`, `git add -A`, `git commit -m "Add Claude Code kit"`.
- The human is logged in to EAS on this machine (`eas login`, interactive) before the build step; GitHub repository created.

## Do, in this order

1. **Package-manager hardening before any install (A36).** Create `.npmrc` exactly as in `docs/DEPENDENCY-POLICY.md`. Confirm with `npm config get ignore-scripts` (true) and `npm config get min-release-age` (7). Add `"engines": { "node": ">=22.13", "npm": ">=11.10" }` to `package.json` once it exists.
2. **Scaffold without installing.** Check the current create-expo-app usage on docs.expo.dev and with `npx create-expo-app@<version> --help` (choose a version at least 7 days old). Create a blank TypeScript SDK 58 project in a temporary sibling folder with `--no-install`, then move its files into the repo root. Keep the kit's `README.md`, `CLAUDE.md`, `docs/`, `design/` and `.claude/`; merge `.gitignore`; delete the temporary folder. Package name `mathfacts`.
3. **Show the dependency list to the human and get approval before installing**, then install (every install asks permission):
   - `npx expo install` (SDK-matched): expo-router, expo-linking, expo-constants, expo-dev-client, expo-sqlite, expo-font, expo-splash-screen, expo-status-bar, expo-haptics, expo-audio, expo-file-system, expo-sharing, expo-document-picker, expo-keep-awake, expo-crypto, react-native-reanimated, react-native-worklets, react-native-svg, react-native-gesture-handler, react-native-safe-area-context, react-native-screens. Installing the later-increment modules now is deliberate: one development client covers Increments 1–2, and the allowlist check proves from day 1 that none of them adds a permission.
   - Exact pins: zustand (check 5.0.16 vs 5.1.x, §13.4), drizzle-orm 0.45.2 or later (CVE-2026-39356), @expo-google-fonts/fredoka, /atkinson-hyperlegible, /nunito, /lexend.
   - Dev, exact pins: typescript (Expo's choice), drizzle-kit 0.31.x, jest-expo, jest, @testing-library/react-native, fast-check, better-sqlite3 and its types, eslint with Expo's flat config, @types/jest.
   - Migrations bundling (§6.7): prefer a small `scripts/gen-migrations.mjs` that turns drizzle-kit's SQL output into a TypeScript module (no inactive Babel plugin, T31). Fall back to `babel-plugin-inline-import` 3.0.0 pinned exactly only if the generator proves impractical; record the choice.
   - Never add expo-updates, analytics, crash, ad, notification, WebView or browser packages. No `updates` or `runtimeVersion` config (A17).
   - Then `npm ci` must succeed from a clean `node_modules` with scripts disabled. `better-sqlite3` is the only named rebuild (`npm rebuild better-sqlite3`, test job only).
4. **EAS CLI.** Find the newest `eas-cli` release at least 7 days old (`npm view eas-cli time --json`). Ask the human to install exactly that version globally with `--ignore-scripts` (or confirm their installed version) and set `cli.version` to it in `eas.json`.
5. **`app.config.ts` (§6.12, A38, A17).** `orientation: 'portrait'`; `ios.supportsTablet: true`; `ios.infoPlist.ITSAppUsesNonExemptEncryption: false`; `android.blockedPermissions`: `com.google.android.gms.permission.AD_ID` always, plus `android.permission.INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE` when `process.env.EAS_BUILD_PROFILE !== 'development'`; `android.allowBackup` set explicitly to `false` for now (Increment 4 switches it on with the A44 backup rules plugin); the dev-client generated scheme only in development (`addGeneratedScheme`); plugins `expo-router` and `['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }]`; `ios.privacyManifests` stub with `NSPrivacyTracking: false`, no collected data types, and the required-reason API categories the plan lists (confirm the exact reason codes against Apple's documentation; record unknowns). Verify option names against the SDK 58 docs before writing.
6. **`eas.json`.** Profiles `development` (dev client, internal), `development-simulator` (iOS simulator), `preview` (internal distribution), `production`. `cli.version` exact. Confirm EAS installs with `npm ci` and honours the repo `.npmrc`; note the evidence.
7. **TypeScript, lint, tests.**
   - `tsconfig.json`: strict, `@/*` → `src/*`, typed routes on.
   - ESLint flat config with every §6.12 rule: engine may not import react/react-native/expo-*; no `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource` in `src/` and `app/`; the A36 network sinks (remote image `uri`, expo-file-system download APIs, `useFonts` URLs, `Asset.fromURI`); no WebView/browser/updates/analytics modules; `Linking` only under `app/parent/`; `no-console` (allow only in `src/platform/log.ts`); no `setInterval` in `src/ui/game`, `src/features/play`, `app/play`.
   - Jest projects: `engine` (node env, `src/engine/**`), `components` (jest-expo preset), `sql` (node env, better-sqlite3, `test/sql/**`). Coverage thresholds: `src/engine` 95% lines (enforced once engine code exists).
   - `package.json` scripts: `typecheck`, `lint`, `test` (engine + components), `test:engine`, `test:components`, `test:sql`, `check:permissions`, `check:deps`, `check:lockfile`, `check:contracts`, `check:engine-tests`, `ci` (all of the above in order).
8. **Check scripts in `scripts/`, each with its own tests:**
   - `check-permissions.mjs`: runs on `npx expo prebuild --clean --no-install` output (and later on AAB/APK/IPA). Android: permissions equal `VIBRATE` + `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (network permissions only when the profile is development); not debuggable; no cleartext; only the launcher activity exported; FileProviders not exported. iOS: no `NS*UsageDescription`, no `UIBackgroundModes`, no `CADisableMinimumFrameDuration`, no `NSAllowsArbitraryLoads`, no `UIFileSharingEnabled`/`LSSupportsOpeningDocumentsInPlace`; entitlements without iCloud, app groups, push or associated domains. Fixture tests: manifests and plists that add `RECORD_AUDIO`, `INTERNET` in a non-development profile, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `NSMicrophoneUsageDescription`, `UIBackgroundModes`, `CADisableMinimumFrameDuration` each fail; the real prebuild passes. `ios/` and `android/` stay gitignored (generated).
   - `check-deps.mjs`: direct-dependency allowlist (`scripts/allowlists/dependencies.json`) and native-module allowlist (`scripts/allowlists/native-modules.json`); fails on anything new, on `expo-updates`, and if `npm explain` finds `@react-native-community/cli-server-api` below a fixed version (20.0.0, 19.1.2, 18.0.1), `react-server-dom-webpack`, or flagged `esbuild`.
   - `check-lockfile.mjs`: every `resolved` is `https://registry.npmjs.org/…` and every entry has a `sha512` integrity.
   - `check-contracts.mjs`: on a PR, fails if any path listed in `docs/CONTRACTS.md` changed without a new changelog row there.
   - `check-engine-tests.mjs`: every non-type module under `src/engine/` has a sibling `*.test.ts`.
9. **CI (`.github/workflows/ci.yml`)** on push and pull_request: jobs `typecheck`, `lint`, `test`, `sql` (with `npm rebuild better-sqlite3`), `audit` (osv-scanner failing on High/Critical runtime findings, `npm audit --omit=dev --audit-level=high`, `npm audit signatures`, lockfile lint, dependency allowlists, `npm explain` checks), `native-config` (prebuild + permission check), `policy` (contracts check, engine-tests check, and the human-review gate: fail when a PR touches `src/engine/game/**`, `src/engine/npc/**`, `src/state/**`, `src/platform/**`, `src/ui/variants/Timer/**`, `app/play/**`, `modules/**` or `plugins/**` without the label `human-reviewed`, read from the event payload). Every action pinned to a full commit SHA that you look up (never guess), `permissions: contents: read`, no `pull_request_target`, `npm ci` everywhere. Add `nightly.yml` (audit), `eas-build.yml` (manual dispatch or protected tags only, GitHub environment `release` with a required reviewer, `EXPO_TOKEN` from that environment), `.github/dependabot.yml` (npm and github-actions, 7-day cooldown, Expo packages grouped; verify the cooldown key in GitHub docs) and a PR template with the human-review and definition-of-done checklist.
10. **App skeleton.** expo-router with every route in PLAN §6.3 stubbed (each stub shows its route name), `app/_layout.tsx` providers placeholder, `src/platform/log.ts` (`log()` writes only in `__DEV__`, never in production), copy `design/themes.ts` to `src/theme/themes.ts` byte for byte plus a test that the two files are identical. Folders from §6.3 created with a short `README.md` only where useful.
11. **Commit, push, protect.** Commit in logical commits on a branch `bootstrap/p0`, push (ask), open a PR (ask). When CI is green, ask the human to merge and to set branch protection on `main` requiring every CI job (or run the `gh api` call with their approval).
12. **First EAS development build.** With the human's approval: `eas build --profile development --platform android`; install on the Android phone; open every stub route. iOS: once the Apple enrollment is active, register devices (`eas device:create`, human) and build `--platform ios`; until then `development-simulator` if a Mac is available.

## Contracts to honour

None exist yet (`/inc1-02-contracts` writes them). Do create the folders that will hold them; do not write their contents.

## Tests to write

Permission-check fixture tests; lockfile-lint tests; dependency-allowlist tests; a lint-rule fixture test proving `fetch`, `console.log`, and a react import in `src/engine` each fail lint; the `themes.ts` identity test; one trivial test per Jest project so every project runs.

## Acceptance criteria

- `npm ci` from scratch succeeds with `ignore-scripts=true`; `npm config get min-release-age` prints 7.
- `npm run ci` green locally; the same checks green in GitHub Actions on the PR; branch protection requires them.
- The permission check passes on the prebuild output and fails on every fixture; no `expo-updates`, `updates` or `runtimeVersion`.
- Every stub route opens in the development build on an Android phone (iOS recorded as pending if enrollment is not active).
- `src/theme/themes.ts` is byte-identical to `design/themes.ts`.

## Do not

- Run any install before `.npmrc` exists, or weaken `.npmrc` for any reason (urgent patches follow `docs/DEPENDENCY-POLICY.md`).
- Add any package outside the approved list, or any network, analytics, crash, ad, notification, update or WebView module.
- Commit `ios/`, `android/`, keystores, `.env` files or tokens; print tokens.
- Write contract files or feature code.

## Human checkpoint

The human reviews `.npmrc`, `app.config.ts`, the CI workflows and the allowlists, merges the PR, sets branch protection, and installs the dev build. Record in `docs/PROGRESS.md`.

## Report back and update progress

Set step 01 to `done` in `docs/PROGRESS.md` (commit SHA, build ID, notes on iOS status, migration-bundling choice, any version that differed from §6.2). Report: installed versions table, CI job list with status, permission-check output, build ID, open items. Next: `/inc1-02-contracts` (it can run while the EAS build is in progress).

Notes from the user: $ARGUMENTS
