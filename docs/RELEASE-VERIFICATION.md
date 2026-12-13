# Release verification (A44, PLAN §6.12, §6.13, §11.5, §13.8, §14.3)

The gate every release candidate passes before a store build is submitted. Written in i4-05 on 2026-12-13, run on what existed then: the working-tree prebuild (production and preview), the autolinking list, the v0.3.0 preview APK and the dependency audit. Everything that needs a production-profile build, a device, a Mac or a third-party tool is listed as a human step with instructions.

Results are one of: **pass**, **fail**, **human step, not done**, **not available**, **pending: production build not approved yet**. Sign-off is initials and date by the developer; blank until done. A failing row blocks the release unless it has a documented exception accepted by the developer (section 4); a network request, an extra permission or an unknown SDK is never an exception.

Evidence for the automated rows is in `release/evidence/i4-05/`. Re-run the same commands on the release-candidate artifacts and store the output in `release/evidence/<version>/`.

## 1. Automated checks

Scripts: `scripts/check-permissions.mjs` (manifest, plist, entitlements, backup attributes), `scripts/verify-release.mjs` (artifact gate: bundle, SDK, provenance, autolinking), `scripts/allowlists/sdk-denylist.json`. Their failing fixtures are in `scripts/check-permissions.test.mjs` and `scripts/verify-release.test.mjs` (run by `npm run test:scripts` and so by `npm run ci`). `npm run check:autolinking` is in `npm run ci`.

Artifact commands (replace paths; `--profile` is the EAS profile the artifact was built with):

```
node scripts/verify-release.mjs --artifact <app.apk>  --profile production --expect-eas-build-id <id>
node scripts/verify-release.mjs --artifact <app.ipa>  --profile production --expect-eas-build-id <id> --store
node scripts/verify-release.mjs --artifact <App.app>  --profile e2e        --expect-eas-build-id <id>   # simulator build
node scripts/check-permissions.mjs --profile production --apk <app.apk>
```

`verify-release` runs the permission, manifest, plist, entitlement and A44 backup rules from `check-permissions` and adds the bundle, SDK, provenance and `embedded.mobileprovision` rules. An AAB cannot be read without bundletool (not installed): verify the APK from the same Gradle build, or extract a universal APK with bundletool (human step).

| # | Check | Method | Evidence | Result | Sign-off |
| --- | --- | --- | --- | --- | --- |
| A1 | Prebuild, production profile: permissions equal allowlist, not debuggable, no cleartext, launcher only exported, FileProviders not exported, no `NS*UsageDescription` (dev launcher keys stripped by its release phase), no background modes, no `CADisableMinimumFrameDuration`, no arbitrary loads or file sharing, entitlements clean, A44 backup rules | `EAS_BUILD_PROFILE=production npx expo prebuild --clean --no-install`, then `node scripts/check-permissions.mjs --profile production` | `release/evidence/i4-05/permissions-prebuild-production.txt` | pass (2 platforms) | |
| A2 | Prebuild, preview profile (same rules) | same with `preview` | `release/evidence/i4-05/permissions-prebuild-preview.txt` | pass (2 platforms) | |
| A3 | v0.3.0 preview APK, merged manifest and A44 backup attributes | `node scripts/check-permissions.mjs --profile preview --apk <apk>` | `release/evidence/i4-05/check-permissions-apk-v0.3.0-preview.txt` | fail, expected: the APK predates A44 (`allowBackup=false`, no backup rule references). Permissions, debuggable, cleartext and exported components pass. Not a release candidate | |
| A4 | v0.3.0 preview APK, full artifact gate | `node scripts/verify-release.mjs --artifact <apk> --profile preview` | `release/evidence/i4-05/verify-release-apk-v0.3.0-preview.txt` | fail, same three A44 findings only. Passes: Hermes bundle with no dev markers; no dev-client, `expo-updates` or analytics, ads or crash SDK strings in dex and native libraries; package, version name, version code and EAS build ID marker consistent; `devPermissions` marker false. APK SHA-256 in `apk-v0.3.0-sha256.txt` | |
| A5 | Autolinking list against `native-modules.json`; banned names (`expo-updates`, analytics, ads, crash, notifications, tracking) | `npm run check:autolinking` (Android and iOS resolution, local modules included); also `npm run check:deps` for the `node_modules` scan | `release/evidence/i4-05/autolinking.txt` | pass | |
| A6 | `Podfile.lock` against the SDK name list | `node scripts/verify-release.mjs --autolinking --podfile-lock ios/Podfile.lock` after `pod install` on a Mac | | human step, not done (no Podfile.lock without `pod install`, which downloads pods) | |
| A7 | Gradle release classpath against the approved modules | `cd android && ./gradlew :app:dependencies --configuration releaseRuntimeClasspath` on the production prebuild; list every group:artifact and compare with the approved native modules plus AndroidX, Kotlin, OkHttp, Fresco and React Native's own. Needs a network to resolve dependencies | | human step, not done (Gradle downloads dependencies) | |
| A8 | Release APK, production profile: all of A3 and A4 | the two artifact commands above on the production APK (and the AAB's universal APK) | | pending: production build not approved yet | |
| A9 | Release IPA, production profile: Info.plist and entitlements rules, no `embedded.mobileprovision`, bundle ID, build number, EAS build ID, no dev-client or `expo-updates`, Hermes bundle with no dev markers, SDK strings | `node scripts/verify-release.mjs --artifact <ipa> --profile production --store --expect-eas-build-id <id>` on a Mac (reads the binary plist with `plutil`, entitlements with `codesign`) | | pending: production build not approved yet (iOS needs Apple enrollment). The iOS path of the script is tested on fixtures only; it has not yet run on a real `.app` or IPA | |
| A10 | e2e builds are not releasable and carry the e2e profile only | `node scripts/verify-release.mjs --artifact <e2e .apk> --profile e2e` and `<e2e .app>`; the e2e build is expected to pass the permission, SDK and provenance rules (it is a release build with the time scale on) | | pending: e2e builds `eb7fac6a-e72e-46bc-a9d1-aeb946ab6d3a` (Android) and `f7a292d7-1be7-411e-895d-ebc6bcb8068c` (iOS simulator) not downloaded by this stream | |
| A11 | E2E flag only in the `e2e` profile | `npm run check:e2e-flag` (eas.json, app config, source allowlist), part of `npm run ci` | CI | pass | |
| A12 | Dependency audit | `npm audit --omit=dev --audit-level=high`, `npm audit signatures` | `release/evidence/i4-05/npm-audit-summary.txt` | pass (0 high or critical; 23 moderate in production tree, see summary; 1334 signatures verified) | |
| A13 | osv-scanner and Socket | `osv-scanner scan source -r .`; Socket on lockfile changes | CI | human step, not done here (osv-scanner not installed locally; runs in CI) | |
| A14 | Expo SDK compatibility | `npx expo install --check` | `release/evidence/i4-05/expo-install-check.txt` | 8 packages behind the SDK 58 patch set (expo 58.1.1 to ~58.1.3, expo-dev-client, expo-file-system, expo-router, expo-sqlite, expo-status-bar, react-native 0.88.1 to 0.88.2, react-native-screens). Not applied: dependency changes need developer approval and `min-release-age=7`. Decision needed before the release candidate (section 4) | |
| A15 | `expo-doctor` | `npx expo-doctor` | | human step, not done (npx would download the package). Run once before the release candidate | |
| A16 | Lockfile lint, direct-dependency and native-module allowlists | `npm run check:lockfile`, `npm run check:deps` | CI | pass (1457 packages) | |
| A17 | §13.4 advisories | see summary: drizzle-orm 0.45.4, worklets 0.13.0, no `cli-server-api`, no `react-server-dom-webpack`, esbuild dev-only, SQLite 3.53.3, expo-audio plugin flags off | `release/evidence/i4-05/npm-audit-summary.txt` | pass | |

The gate scripts have failing fixtures for: debuggable build, extra permission, development-permission marker, exported service, bundle ID mismatch, EAS build ID mismatch or empty, malformed git SHA, analytics SDK string (Android and iOS), crash-reporter string, `expo-updates` classes (Android and iOS), dev-client class in production, E2E flag name or `__DEV__ = true` in the bundle, non-Hermes bundle, missing bundle, `embedded.mobileprovision` in a store build, usage string, background modes, `CADisableMinimumFrameDuration`, file sharing, iCloud and push entitlements, unknown or banned autolinked module, `expo-updates` or analytics pod in `Podfile.lock`.

## 2. Human steps (instructions)

Each needs the developer (and, for iOS, a Mac and a device or the release archive). Record the result, the evidence file and your initials here when done.

| # | Check | Instructions | Evidence to keep | Result | Sign-off |
| --- | --- | --- | --- | --- | --- |
| H1 | iOS privacy manifest and report | Archive the production build in Xcode (or take the EAS `.xcarchive`). Organizer, select the archive, Distribute, or "Generate Privacy Report" (Xcode 15+): save the PDF. Expect: no tracking, no tracking domains, no collected data types; required-reason API entries for UserDefaults (CA92.1), system boot time (35F9.1), file timestamp and disk space only as declared in `app.config.ts` `ios.privacyManifests`. Convert key lines to text and commit as `release/golden/privacy-report.md` (first release: create it; later: diff against it) | `release/golden/privacy-report.md`, the PDF | human step, not done (no physical device, no Apple enrollment) | |
| H2 | Merged privacy manifest in the IPA | `unzip -p app.ipa 'Payload/*.app/PrivacyInfo.xcprivacy' \| plutil -p -`, and for each framework `Frameworks/*/PrivacyInfo.xcprivacy`. Confirm the app's own manifest has `NSPrivacyTracking` false and no collected data | the `plutil` output | human step, not done | |
| H3 | MobSF on the release APK/AAB and IPA | Run a self-hosted MobSF (Docker, `opensecurity/mobile-security-framework-mobsf`) on a machine, upload the APK/AAB and IPA, save the PDF reports. Act on exported components, backup flag, debug flag, cleartext and secrets findings. **Expected findings, to be accepted:** no certificate pinning (no network), no root or jailbreak detection, Hermes bytecode not decompiled, `allowBackup=true` (A44, limited to SQLite with client-side encryption by the backup rules). Anything else: investigate | MobSF PDFs | human step, not done (no downloads or installs allowed in this stream) | |
| H4 | Play Console SDK insights | Play Console, the app, Release, App bundle explorer or Policy and programs, App content, SDKs (SDK insights): list the SDKs it detects for the release. Expect only AndroidX, Kotlin, OkHttp, Fresco and React Native components; no ads, analytics or crash SDK | screenshot | human step, not done (store release on hold) | |
| H5 | Zero-network proof, iOS | On the device with the production or TestFlight build: Settings, Privacy and Security, App Privacy Report, on. Run the full Maestro suite, an export, a restore and a Delete all. Afterwards open App Privacy Report: the app must show no network activity. Second run: proxy the device through mitmproxy (`mitmweb`, device Wi-Fi proxy set to the Mac, trust the CA only for this test) and repeat; expect zero requests | App Privacy Report export, mitmproxy flow count 0 | human step, not done (no physical device) | |
| H6 | Zero-network proof, Android | The production build has no `INTERNET` permission (A1, A8). Run flow 07 (`e2e/flows/07-airplane-first-run.yaml`) in airplane mode. Once with networking on: `adb shell pidof <package>`, then `adb shell cat /proc/net/tcp /proc/net/tcp6 /proc/net/udp` filtered by the app's UID (`adb shell dumpsys package <package> \| grep userId`): no sockets | command output | human step, not done for the release candidate. Flow 07 itself runs on the e2e emulator build (i4-03) | |
| H7 | Logs | During a full flow on the production build: `adb logcat -v time \| grep -i -E 'ReactNativeJS\|<package>'` and iOS Console.app filtered to the process. Add a child with a recognisable nickname (for example `Zq7Marker`) first. The nickname, answers and scores must not appear in either log | log excerpts with the marker search result | human step, not done | |
| H8 | Android backup | On a debug-signed or release build with a test Google account (or local transport): `adb shell bmgr enable true`, `adb shell bmgr backupnow <package>`; then `adb shell bmgr list transports` and inspect the backup, or use `adb shell run-as` on a debuggable build to confirm only `files/SQLite/*` is selected by `data_extraction_rules.xml` and `backup_rules.xml`. `diagnostics.db` and exports must not be included | output | human step, not done (rules are asserted statically on the prebuild in A1 and on the APK attributes in A3) | |
| H9 | Exports gone after sharing | Export CSV and JSON backup, share, then check the cache directory (`adb shell run-as <package> ls cache/exports` on a debuggable build; Files app on iOS): empty after the share sheet closes and after relaunch | note | human step, not done | |
| H10 | CSV injection | Open an export containing nicknames `=1+1` and `@SUM(1)` in Excel, LibreOffice and Google Sheets: all must show as text | screenshots | human step, not done | |
| H11 | Corrupt-file restore corpus | Restore each of: 0 bytes, 200 MB, deeply nested JSON, `1e400`, `__proto__` keys, bidi nicknames, duplicate IDs, a score mismatch. Each is rejected with no change and no crash. Then export, Delete all, restore, relaunch, open every card and fact map | note | human step, not done on devices. Unit coverage of the validator exists in i4-01 | |
| H12 | Gate, links, lockout | Deep links cold and warm; cooldown escalation survives a kill | Maestro flows 08 and 09 | human step: flows run on the emulator and Simulator in i4-03; a device run is not available | |
| H13 | Store consoles and accounts (quarterly and before each release) | MFA on the Expo, Apple Developer, Google Play, GitHub and registrar accounts; review store user lists; rotate the App Store Connect key and `EXPO_TOKEN`; restore test of the keystore copy; domain auto-renew and lock (§11.6, §13.8) | checklist in `docs/ACCOUNTS.md` | human step, not done | |
| H14 | Release-candidate builds | `eas build --profile production --platform android` and `ios`, each needs the developer's approval and costs EAS build minutes | EAS build IDs | pending: production build not approved yet | |
| H15 | Symbol retention on the first production build | Section 1 of `docs/TRIAGE-RUNBOOK.md`: confirm `buildArtifactPaths` find the mapping, native symbols, source map and dSYM; store them; upload mapping and native symbols to Play Console | files filed by build ID | pending: production build not approved yet | |

## 3. Release-candidate sign-off (fill per candidate)

| Item | Android | iOS |
| --- | --- | --- |
| Version, build number | pending: production build not approved yet | pending |
| EAS build ID | pending | pending |
| Artifact SHA-256 | pending | pending |
| `verify-release` output | pending | pending |
| `check-permissions` output | pending | pending |
| MobSF report | pending | pending |
| Privacy report diff | not applicable | pending |
| Zero-network run | pending | pending |
| Logs and backups | pending | not applicable (backups are iCloud, excluded by the app: no entitlements) |
| Symbols filed | pending | pending |
| Reviewer verdict (test-and-security-reviewer) | pending | pending |
| Developer sign-off | | |

## 4. Exceptions and decisions for the developer

1. **Git SHA marker is empty** (accepted by the project, documented): the repository uses SHA-256 object names, so EAS's `EAS_BUILD_GIT_COMMIT_HASH` does not match the 7-40 hex SHA-1 pattern and the markers stay empty. `verify-release` records a note, not a failure. If a non-empty value ever appears, it must be hex and match `--expect-git-sha` if given. Consequence: map a build to its commit through the EAS build ID in the Expo dashboard.
2. **E2E flag cannot be found by name in a built bundle.** Expo inlines `EXPO_PUBLIC_*` into the Hermes bytecode, so the literal name is absent whether or not the flag is on (confirmed on the v0.3.0 bundle: no `EXPO_PUBLIC_` strings at all). `verify-release` finds the name only in un-inlined bundles. The protection for production is therefore: `npm run check:e2e-flag` (only the `e2e` profile sets it), the `e2e` profile having no `submit` entry, and the in-app self-check (`E2E_FLAG_IN_PROD`, checked by hand in section 2, step 3 of `docs/TRIAGE-RUNBOOK.md`). Developer decision: accept this, or have the integration owner add a distinctive marker string that exists only when the flag is on (a source change in `src/platform/`, which needs `human-reviewed`).
3. **Release stubs are not findings.** A release APK contains the empty `DevLauncherPackage` and `DevMenuPackage` classes (expo-dev-launcher and expo-dev-menu `disableInRelease` source sets) and the string `expo.modules.updates.UpdatesPackage` (a name list in expo-modules-core), and `expo.modules.updates.ENABLED=false` in the manifest (Expo's default). The denylist is written to allow exactly these and nothing else. Implementation classes (`expo/modules/devlauncher/DevLauncherController`, `expo/modules/updates/...`) fail the gate.
4. **`npx expo install --check` reports eight packages behind** (A14). Updating them is a dependency change that needs the developer's approval and the 7-day release-age rule; decide before the release candidate.
5. **Moderate advisories remain** (A12): minimatch and css-what in tooling paths and `react-native-svg`'s CSS parser, no fix without a breaking Expo downgrade. Accepting them needs the developer's approval; none is high or critical.
6. **The iOS path of `verify-release` has only fixture tests.** First run on a real `.app` or IPA (the e2e simulator `.app` is the first chance) may need small adjustments (for example binary file detection). Treat the first iOS result as provisional.
