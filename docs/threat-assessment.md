# Threat Assessment: Math Facts Game (pre-code)

As of 2026-12-05 · Application security review of the plan only. No app code exists yet.

**Overall risk rating: Moderate before the actions below, Low after them.**

- **Children's data: low risk.** The app keeps very little about each child and has no network code, accounts or SDKs, so the data itself is not very sensitive.
- **Where the real risk sits:**
  1. The developer side: npm supply chain, build pipeline, signing keys and store accounts. Whoever controls these controls the code on children's devices.
  2. Compliance settings that are wrong by default. `expo-audio` adds a microphone permission and background audio unless it is configured not to.
  3. A parental gate that older children in the target audience can read.

Inputs reviewed:
- `game-plan.md`: §1.2, §6, §7, §8.2, §10.2, §11, §13 (testing), §14 (milestones) and §15 (risks). These numbers follow the plan as edited at 19:52 on 2026-12-05, when a separate change added §12 (power) and the proposals A31–A35. That change touched no security-relevant content.
- `tech-options.md`.
- The header and font references in `ui-options/themes.ts`.
- The `<head>` of `ui-options/ui_directions.html`.
- `power_model.py`: standard library only (`dataclasses`, `itertools`), with no file or network I/O, so it has no security relevance.

Limits:
- `npm audit` could not run, because there is no lockfile and network installs are blocked.
- The OSV API and the GitHub advisory API were blocked by the session proxy.
- Advisory data therefore comes from Snyk, GitLab Advisory DB, NVD/osv.dev web pages and vendor write-ups, fetched on 2026-12-05. Some Snyk pages were served as cached copies, and their retrieval dates are noted in §5.

This document is not legal advice.

---

## 0. Summary

### 0.1 Top risks

| # | Risk | L | I | One-line mitigation |
| --- | --- | --- | --- | --- |
| 1 | A compromised npm package runs at install time on the dev machine, the CI runner or the EAS build worker. It steals tokens and signing credentials, or plants code in the app. | M | H | Block install scripts, add a 7-day release-age cooldown, use `npm ci` with a committed lockfile and exact pins, run `npm audit signatures` and osv-scanner/Socket in CI, and pin GitHub Actions to commit SHAs. All of this in P0. |
| 2 | Takeover of the Expo, Apple, Google Play or GitHub account. A malicious build reaches children through a normal store update. | L–M | H | Phishing-resistant MFA, a least-privilege robot token and submit keys, managed or manual publishing, and an offline copy of the upload key. |
| 3 | Default native config breaks the "no microphone, no network, no SDKs" promise. `expo-audio` adds `RECORD_AUDIO`, `NSMicrophoneUsageDescription`, a media-playback foreground service and the iOS `audio` background mode by default. | H | M–H | Turn off the `expo-audio` plugin flags, and have CI assert that the merged manifest and Info.plist match an allowlist. |
| 4 | A child bypasses the parental gate. Reading a number in words is a grade-level skill for the older part of the audience. The child then deletes, exports or restores data. | M | M | Escalating cooldown that survives restarts, a fresh challenge before destructive actions or export, an automatic snapshot with undo, and an optional parent PIN. Also lock down deep links. |
| 5 | A malformed or hostile backup file causes a crash loop or replaces data with junk. A CSV opened in Excel runs formulas. | L–M | M | Size cap, strict validation (safe integers, no unknown keys, foreign-key check, re-validation of `config_json`), a snapshot before restore, and neutralising of `= + - @` at the start of CSV text cells. |

### 0.2 Vulnerabilities found in the planned dependencies

- **drizzle-orm: CVE-2026-39356 / GHSA-gpj5-g38j-94v9 (High, CVSS 7.5).**
  - SQL injection through improperly escaped identifiers in `sql.identifier()` and `.as()`.
  - Affects all versions before 0.45.2, and 1.0.0-beta.2 up to (not including) 1.0.0-beta.20. Fixed in 0.45.2 and 1.0.0-beta.20.
  - The plan says only "0.45.x", so **pin 0.45.2 or later exactly**.
  - The planned design passes no user input into identifiers, so it is not exploitable as designed.
- **react-native-worklets: CVE-2026-97724 (Medium).**
  - Prototype-pollution crash in `clonePlainJSObject`, affecting versions before 0.12.2.
  - The planned 0.13.x is **not affected**.
  - It still matters for import design: a persisted `__proto__` payload kept crashing the app after every restart.
- **@react-native-community/cli(-server-api): CVE-2025-11953 (Critical, 9.8).**
  - Remote code execution through the Metro dev server, exploited in the wild from December 2025 to January 2026.
  - JFrog says Expo's own CLI is not vulnerable.
  - Check that any copy in the lockfile is 20.0.0+, 19.1.2+ or 18.0.1+.
- **Everything else:** no known direct advisories found as of 2026-12-05 for the other planned packages that could be checked. §5 lists them, along with what could not be verified.

### 0.3 Gaps in the current plan

Each gap is detailed in §8.

1. `expo-audio` permission and background defaults are not addressed.
2. Android permissions are handled by a 2-item blocklist rather than an allowlist assertion.
3. `INTERNET` is blocked only in `production`, so the `preview` and `e2e` builds differ from what ships.
4. iOS has no OS-level network block, and the lint ban covers only `fetch`, `XMLHttpRequest` and `WebSocket`.
5. Supply-chain controls stop at "commit the lockfile, pin Drizzle". The dependency audit is scheduled for P6, after 6 phases of installs.
6. There is no account or credential security section.
7. Deep links have no `+native-intent` lockdown and no validation of the gate's return path.
8. The restore validation is not specified: no size limit, integer safety, settings whitelist, foreign-key check or pre-restore snapshot.
9. Nothing guards against CSV formula injection.
10. The location and cleanup of export temp files are unspecified.
11. OS backups are accepted but have no include/exclude or encryption rules.
12. Logging and crash-report hygiene are not covered.
13. Version errors: drizzle-kit has no 0.45.x line, the zustand version may be stale, and the inactive `babel-plugin-inline-import` dependency is not listed.
14. Nickname uniqueness (A22) is not enforced in the schema.

---

## 1. Assets

| ID | Asset | Where it lives | Why it matters | Sensitivity |
| --- | --- | --- | --- | --- |
| A1 | Children's practice data: nickname (often a real first name in practice), colour, glyph, theme, every attempt with timestamps and response times, and game history | `mathfacts.db` and its `-wal`/`-shm` files in the app sandbox; JSON/CSV export files; OS device backups | Child-linked learning and behaviour data. Timestamps reveal daily routines. COPPA posture depends on it never reaching the developer. | Low–Medium |
| A2 | Integrity and availability of that data (progress the child cares about; the parent's game cards) | Same | Loss through a child's actions, a bad restore or a crash loop is the most likely real harm | Medium to users |
| A3 | Device integrity and the privacy promise: no network, no microphone, no links out, no SDKs | Native config (merged AndroidManifest, Info.plist, entitlements, PrivacyInfo.xcprivacy) and the dependency tree | Kids Category / Play Families status and §11's "we collect nothing" claim | High (compliance) |
| A4 | Signing keys: iOS distribution certificate and provisioning profile; Android upload keystore; Play app-signing key | EAS credentials service (the first two); Google (Play App Signing) | Signed builds are how code reaches children | High |
| A5 | Accounts and tokens: Expo/EAS (plus `EXPO_TOKEN`); Apple Developer and App Store Connect (plus the ASC API key used by EAS Submit); Google Play Console (plus the service-account JSON); GitHub repo and Actions secrets; the domain and email behind the privacy-policy URL and contact address; the developer's workstation | Various | Control of A4, A6 and the store listings | High |
| A6 | Update channel: store releases only, no OTA (A17) | App Store, Google Play | The only path for new code; it must stay that way | High |
| A7 | Source, lockfile, CI and build workers | GitHub, GitHub Actions, EAS Build | This is where supply-chain code executes | High |
| A8 | Design mockup board | `ui_directions.html`, viewed by the designer and client | No child data is involved | Negligible |

## 2. Trust boundaries and data flows

```mermaid
flowchart LR
  Child(("Child<br/>holds an unlocked device")) -->|"keypad, taps"| ChildUI["Child area"]
  Parent(("Parent")) -->|"passes gate"| ParentUI["Parent area"]
  ChildUI -. "TB1: parental gate" .- ParentUI
  ChildUI --> DB[("SQLite in sandbox")]
  ParentUI --> DB
  ParentUI -->|"TB3: export via share sheet"| Share["Other apps: AirDrop, mail, Files, chat"]
  Picker["TB4: document picker (backup JSON)"] -->|"restore parser"| ParentUI
  OtherApps["Web pages, QR codes, other apps"] -->|"TB5: URL scheme / intents"| Router["expo-router"]
  DB -->|"TB2: OS backup"| Cloud["iCloud / Google Drive / D2D transfer"]
  App["App process"] -->|"TB2: logs, crash reports, snapshots"| OS["OS services"]
  NPM["npm registry"] -->|"TB7: install scripts, config plugins, Babel plugins"| Build["Dev machine / CI / EAS worker"]
  Build -->|"TB8: EAS Submit"| Stores["App Store / Play"] --> Devices["Children's devices"]
  Mock["Mockup HTML"] -->|"TB9: CSS and fonts"| CDN["cdn.jsdelivr.net"]
```

| Boundary | Who or what is on the other side | Trust |
| --- | --- | --- |
| TB1: child ↔ parent area | A child who is curious but not malicious, has the unlocked device, and can read numbers. Siblings too. | Untrusted for configuration and destructive actions |
| TB2: app ↔ OS services | iCloud/Finder backup, Google Auto Backup and device-to-device transfer, app-switcher snapshots, system logs, platform crash reports (App Store Connect, Play vitals), third-party keyboards | Trusted platform, but data leaves the sandbox |
| TB3: app → share sheet | Whatever app or person the parent chooses | Out of the app's control once shared |
| TB4: document picker → restore | Any file the parent picks: corrupt, from a newer version, hand-edited, or from another family | **The only untrusted structured input** |
| TB5: OS → app via URL scheme or intents | Web pages, QR codes, other apps | Untrusted |
| TB6: app ↔ network | None at runtime. Android production builds lack `INTERNET`. iOS has no OS-level block. | Must stay empty |
| TB7: npm → build machines | Over 1,000 transitive packages: install scripts, `binding.gyp`, Expo config plugins (which run at prebuild and can change native projects), Babel and Metro plugins | Untrusted code running with build credentials |
| TB8: CI/EAS → stores → devices | EAS Submit credentials, App Store Connect, Play Console | High-value |
| TB9: mockup → CDN | jsDelivr | Low |

---

## 3. Threat model (STRIDE)

The scale is L/M/H. Likelihood covers the app's lifetime. Impact is to children, parents, the developer or compliance. "Plan" says what the current plan already does.

### 3.1 Parental gate and the child side

| ID | STRIDE | Scenario | L | I | Plan | Mitigation to add |
| --- | --- | --- | --- | --- | --- | --- |
| T1 | Elevation | **A child reads the number in words and passes the gate.** "Four thousand six hundred twelve" is place-value reading, taught around grades 2–4, and Google's target bands go up to 12. Brute force is impractical (9,000 values, 3 tries per 30 s), but reading needs no brute force. | M (H for 9+) | M | Number in words (A15). 3 misses start a 30 s cooldown. Relocks on leaving the parent area, on background and after 5 min idle. | (a) **Escalating cooldown** of 30 s → 2 min → 10 min, persisted, reset by a success. (b) **Re-challenge for destructive or exfiltrating actions**: Delete all, Restore, Delete profile, Reset, Export. Use a fresh, longer challenge, for example 5 digits ("forty-two thousand…"), on top of the existing hold-to-confirm. (c) **Undo:** take an automatic JSON snapshot before Delete all, Reset and Restore, kept 24 h in app-private storage with an "Undo" row in Data. (d) **Client decision:** an optional 4–6-digit parent PIN set at onboarding. Store it as a salted SHA-256 hash via `expo-crypto`, and recover through the words gate plus a 24 h wait. Keep the words gate as the default, since Apple accepts adult-level tasks. (e) Make sure the challenge's `accessibilityLabel` speaks the words, not the digits. |
| T2 | Elevation | **A deep link reaches a parent route** (`<scheme>://parent/data`) from a web page, QR code or another app. A variant is a gate URL with a crafted return path, `<scheme>://gate?returnTo=https://…`. expo-router may open external hrefs with `Linking`, which would be a gate-free link out (verify the router's behaviour). | L | M | `parent/_layout.tsx` redirects to the gate. P3 has a deep-link test. | Add `app/+native-intent.tsx` so production rewrites **every** inbound system path to `/` (the app has no inbound links; snippet in §4.2). Only accept a `returnTo` that matches an internal parent route (regex allowlist; never an absolute URL). Re-check the guard on focus and when the unlock timer expires, not only on mount. Validate that `profileId` and `gameId` parameters exist. |
| T3 | Tampering | **Gate state bypass:** kill and relaunch the app to clear the cooldown, or change the device clock. | L | L | The cooldown is stored in `app_setting`; the unlock is held in memory. | Store the cooldown as `{untilWall, setAtWall}`. Treat a backwards clock jump as "cooldown still active". Never restore gate state from a backup (§4.1). |
| T4 | Tampering / DoS | **A child destroys data** after passing the gate: deletes a profile, resets, deletes everything or restores the wrong file. | M | M | 3 s hold-to-confirm that names the consequence | T1 (b) and (c). Restore also takes a pre-restore snapshot (§4.1). |
| T5 | Spoofing | A child plays as a sibling, since profile switching needs no gate. This skews the sibling's fact map. | M | L | Design choice (A2) | Accept. Optionally show "Playing as Maya" on the countdown screen. |
| T6 | Tampering | **Local score tampering**: editing the DB on a rooted or jailbroken device, restoring a hand-edited backup, or clock games during pause. | L | L | A23 invariant tested | Accept. There is no leaderboard, reward or purchase. On restore, recompute or verify `game.score = SUM(points)` and reject mismatches. Backwards clock jumps during pause only let a child pause longer. |
| T7 | Elevation | **Leaving the app without the gate** (Kids guideline 1.3): a stray `Linking.openURL`, a `mailto:` in the privacy page, a store-review prompt. | L | H (rejection) | Links only in the parent area (§10.2) | Lint rule: `Linking.openURL`, `<Link href="http…">` and `expo-store-review` are allowed only under `app/parent/**`. Ban `expo-web-browser`. |

### 3.2 Children's data leaving the device

| ID | STRIDE | Scenario | L | I | Plan | Mitigation to add |
| --- | --- | --- | --- | --- | --- | --- |
| T8 | Info disclosure | **An export file travels further than intended**: AirDrop, chat or a cloud drive, or the file stays in Documents or Downloads. | M | L–M | Gated export to the share sheet; date-based file names with no nickname | Write to `Paths.cache/exports/`, never Documents or public Downloads. Delete after `shareAsync` resolves, and sweep the folder at startup. Show a one-line notice: "This file contains your children's nicknames and results." Offer per-child export. |
| T9 | Info disclosure | **OS backups** include the DB. iCloud/Finder back up `Documents/`. Android Auto Backup is on by default (`allowBackup` defaults to `true`) and includes `getFilesDir()`, as does device-to-device transfer. | H (default) | L | Deliberate, and disclosed in the privacy policy (§6.7, §11.4) | Keep backups, since they reduce data loss, but make them deliberate. (a) Set `android.allowBackup: true` explicitly. (b) Add a config plugin for `dataExtractionRules` (Android 12+) and `fullBackupContent` (Android 11 and lower) that includes only the SQLite folder and requires client-side encryption (§4.4). (c) Run `PRAGMA wal_checkpoint(TRUNCATE)` on AppState background so backups are consistent. (d) iOS: make sure `UIFileSharingEnabled` and `LSSupportsOpeningDocumentsInPlace` are absent, so the DB never appears in Files or Finder. (e) Do **not** add SQLCipher: little value for this data, and it would put the `ITSAppUsesNonExemptEncryption=false` answer in question. |
| T10 | Info disclosure | Screenshots and app-switcher snapshots of parent screens | M | L | None | Accept. The gate relocks on background. Do not set `FLAG_SECURE`, because parents may want to screenshot progress. Optionally blur parent routes on `inactive`. |
| T11 | Info disclosure | **Logs**: `console.*` in release builds reaches logcat (`ReactNativeJS`) and `os_log`, where adb, bug reports and Console.app can read it. | M | L | None | ESLint `no-console`, plus a `log()` wrapper that does nothing unless `__DEV__`. Never log nicknames, rows or file paths. |
| T12 | Info disclosure | **Crash reports**: there is no SDK (good), but platform crash reports (App Store Connect, Play vitals) carry the native crash reason. In React Native release builds, a fatal JS error's message becomes part of that reason. A message containing a nickname would reach the developer. | L | L–M (COPPA: the developer would receive personal information) | No crash SDKs (S2) | Never put user data into `Error` messages. Throw typed errors with codes. Adding Sentry or Crashlytics later requires a new COPPA and store review (already in §11.1). |
| T13 | Info disclosure | A third-party keyboard learns or uploads the nickname | L | L | The hint says to use a nickname | Set `autoCorrect={false}`, `autoComplete="off"`, `spellCheck={false}`, `textContentType="none"` and `importantForAutofill="no"` on the nickname field. |
| T14 | Info disclosure | **The developer receives child data through support**: a parent emails an export or screenshots. That data is now held by the operator. | L–M | M | Not covered | Support text asks parents not to attach exports. Delete any that arrive. The privacy policy says how inbound support email is handled and retained. |

### 3.3 Import, restore and export formats

| ID | STRIDE | Scenario | L | I | Plan | Mitigation to add |
| --- | --- | --- | --- | --- | --- | --- |
| T15 | Tampering / DoS | **A malformed or hostile backup JSON.** Examples: a huge file (out of memory on a 2–3 GB Android), deep nesting, `1e400` (parses to `Infinity`), duplicate or orphan IDs, a 10 k-character or bidi-override nickname, `__proto__` keys, a `config_json` with an NPC average of 0 or empty ops, or `settings` that lock the gate. Outcomes: crash, crash loop on every launch (cards fail to render), or a silent data mess. | L–M | M | Validates `format`, `schemaVersion` and every row; preview; one transaction; "nothing changes on error" (§7.5, §8.2) | The full specification is in §4.1. In short: size cap; strict validation that rejects unknown keys; safe integers only; string rules; referential integrity; engine re-validation of `config_json`; settings whitelist; score recomputation; `PRAGMA foreign_key_check` before commit; pre-restore snapshot; never import raw SQLite files; fast-check fuzzing. |
| T16 | Tampering | **CSV/formula injection.** A nickname such as `=HYPERLINK(…)`, or text from an imported backup, becomes a live formula when the parent opens the CSV in Excel or Sheets. The 16-character cap limits payloads but does not remove them. | L | L–M | None | Quote every field per RFC 4180. Prefix text cells that start with `= + - @`, tab, CR or LF, or their full-width forms, with `'` (OWASP). Keep numeric columns numeric. Reject control characters in nicknames at input. §4.3 has the snippet. |
| T17 | Info disclosure | The export carries more than intended, such as device identifiers or file paths | L | L | Format defined (§7.5) | Unit-test the export schema so it contains only the documented keys. |
| T18 | Integrity | The raw-DB recovery export on the migration-failure screen copies an inconsistent WAL database | L | L | Gated raw export | Produce a consistent snapshot with `SQLite.backupDatabaseAsync` or `serializeAsync` (or checkpoint first), and handle the file the same way as other exports (cache directory, delete after sharing). |

### 3.4 Persistence and SQL

| ID | STRIDE | Scenario | L | I | Plan | Mitigation to add |
| --- | --- | --- | --- | --- | --- | --- |
| T19 | Tampering / Info | **SQL injection.** Confirmed not applicable as designed. CRUD goes through Drizzle's query builder, which binds parameters. Analytics queries go through `db.getAllAsync(sql, params)` with named parameters. The only inputs are keypad digits, the nickname and the restore file. Remaining risk: future string-built SQL, `sql.raw`, dynamic `sql.identifier`/`.as()` (CVE-2026-39356 in drizzle-orm before 0.45.2), or interpolated `execAsync`. | L | L–M | Parameterized design (§6.7) | Pin `drizzle-orm` to 0.45.2 or later exactly. Lint: no template literal with expressions, and no concatenation, as the first argument to `exec`, `getAll`, `getFirst`, `run` or `prepare` (`Async`/`Sync`). Ban `sql.raw` and non-literal `sql.identifier()`. Keep PRAGMAs as constant strings. |
| T20 | DoS | DB corruption or a crash loop at startup | L | M | Migration-failure screen with a gated export | Extend it into a "data problem" safe mode: catch query and parse errors on startup routes and offer Export plus Delete all, instead of crashing. Quarantine any card whose `config_json` fails validation. |

### 3.5 Platform surface

| ID | STRIDE | Scenario | L | I | Plan | Mitigation to add |
| --- | --- | --- | --- | --- | --- | --- |
| T21 | Elevation / Info | **Android exported components and URL handlers.** These include: MainActivity (exported, with a VIEW intent filter for the app scheme); `expo-dev-client`'s generated scheme (on by default through `addGeneratedScheme`); FileProviders from `expo-file-system` and `expo-sharing`; and `expo-audio`'s `AudioControlsService` when background playback is on. | L | M | Not covered | Turn off `enableBackgroundPlayback`. Turn off `addGeneratedScheme` outside the development profile, or confirm the production manifest has no extra scheme. In the merged release manifest, review every `exported="true"` component and confirm each FileProvider is `exported=false` and grants only the export file's URI. |
| T22 | Info / Elevation | **WebView**: none is planned. The risk is one arriving later or transitively, for example to show the privacy policy. | L | M | Privacy policy as in-app text | Put `react-native-webview`, `expo-web-browser` and `expo-auth-session` on the CI dependency denylist. |
| T23 | Info disclosure | **Network and cleartext.** Android production blocks `INTERNET`. iOS has no permission for networking, so the guarantee there rests on code and dependencies. Network can also happen without `fetch`: `<Image source={{uri:'https://…'}}>`, `expo-file-system` download APIs, `useFonts` with a URL, `Asset.fromURI`, `EventSource`. Dev tooling needs the network: Metro on 8081 over LAN, the dev-client launcher, React Native DevTools and `--tunnel`. | L (iOS: L–M) | H (COPPA promise) | Lint ban on `fetch`, XHR and WebSocket; `INTERNET` blocked in production; airplane-mode E2E | Block `INTERNET`, `ACCESS_NETWORK_STATE` and `ACCESS_WIFI_STATE` in **every profile except `development`**. Widen the lint rule to cover the sinks above. On iOS, assert there is no `NSAllowsArbitraryLoads`, `NSLocalNetworkUsageDescription` or `NSBonjourServices` in production. Verify zero traffic on iOS with App Privacy Report and mitmproxy (§6.5). Keep Metro on trusted networks, prefer `adb reverse` or localhost, and do not use `--tunnel` on public Wi-Fi. |
| T24 | Info / compliance | **Permission creep that breaks the kids rules.** `expo-audio` defaults add `RECORD_AUDIO`, `NSMicrophoneUsageDescription`, `FOREGROUND_SERVICE` plus `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, and the iOS `audio` background mode. This contradicts §11.4 ("no audio") and the pause-on-background design, and it shows on the Play listing. Other libraries and the template can add more, such as storage or overlay permissions. Verify on the first prebuild. | **H** | M–H | Blocks `AD_ID` always and `INTERNET` in production only | Set the `expo-audio` plugin flags off (§4.4). CI asserts the merged manifest's permissions are exactly `{VIBRATE}` plus AndroidX's signature-level `…DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`. CI asserts Info.plist has **no** `NS*UsageDescription` keys and no `UIBackgroundModes`. |
| T25 | Tampering | **OTA code push** through `expo-updates`, which would bypass store review | L | H | A17: no `expo-updates`; the native-module CI check lists "updates" | CI fails if `expo-updates` is anywhere in the tree, if `app.config.ts` has `updates` or `runtimeVersion`, or if the binary contains `expo.modules.updates` or `EXUpdates`. If OTA is ever wanted, it needs code signing (`updates.codeSigningCertificate`), `INTERNET`, and a COPPA and Kids re-review. |
| T26 | Tampering | The APK is repackaged and distributed outside the store | L | L–M | Not covered | Accept. Ship only through the stores. Play App Signing. Never publish APK links. |

### 3.6 Build, release, accounts and supply chain

| ID | STRIDE | Scenario | L | I | Plan | Mitigation to add |
| --- | --- | --- | --- | --- | --- | --- |
| T27 | Spoofing / Elevation | **Account takeover** of Expo, Apple, Google or GitHub, through phishing like the 2025 `npmjs.help` lure or through reused passwords. The attacker builds and submits a malicious version, or deletes the app. | L–M | H | Not covered | Phishing-resistant MFA (passkeys or security keys) on the Apple Account, Google and GitHub; at least TOTP on Expo (check passkey support); recovery codes kept offline; a dedicated developer identity. Play Console **managed publishing** and App Store **manual release**, so nothing goes live without a human. Minimal users and roles in both consoles. Registrar lock and auto-renew on the privacy-policy and contact domain, because a lapsed domain linked from a kids listing could be taken over. |
| T28 | Info disclosure | **Exposure of EAS and CI credentials**: EAS-managed signing credentials, the ASC API key, the Play service-account JSON and `EXPO_TOKEN`. Malware running during `npm ci` on a CI runner or **EAS build worker** can read environment variables and credential files. | L–M | H | Not covered | The app has no runtime secrets, and `EXPO_PUBLIC_*` values are public by design. Use EAS env vars with "secret" visibility. Give CI an Expo **robot user** token scoped to the project, stored as a GitHub *environment* secret with a required reviewer. Limit the Play service account to testing tracks and promote to production by hand. Rotate the ASC key each release cycle and immediately after any incident (Expo's 2024 EAS Submit notice asked for exactly this). Enrol in Play App Signing so a leaked upload key can be reset. Keep an offline encrypted copy of the upload keystore (`eas credentials`). `.gitignore` `credentials.json` and keystores, and turn on GitHub secret scanning with push protection. |
| T29 | Tampering / Info | **Malicious npm package at install time** (preinstall, postinstall or `binding.gyp`) on the dev machine, CI or EAS. It steals tokens and keys, injects workflows or editor and agent hooks, or wipes the home directory. The 2025–2026 incidents are in §5.3. | **M** | **H** | Lockfile committed; Drizzle pinned; `npx expo install`; "dependency audit script" in **P6** | Do this in **P0**: `.npmrc` with `ignore-scripts=true`, `min-release-age=7`, `allow-git=none` and `save-exact=true` (§4.5). Use `npm ci` everywhere, EAS included. Rebuild only named packages (`npm rebuild better-sqlite3` in the CI test job), never a bare `npm rebuild`. Alternatively use pnpm 11 with `allowBuilds` and `minimumReleaseAge: 10080`. Add `npm audit signatures`, osv-scanner and Socket. Renovate or Dependabot with a cooldown, and review lockfile diffs. Keep no long-lived tokens in the shell, and no npm login, since nothing is published. |
| T30 | Tampering / Info | **Malicious code shipped in the JS bundle** (like the 2025 chalk/debug wallet hooks), or a dependency that adds a network call or SDK | L–M | H (iOS exfiltration; Android has no network) | Lint network ban; native-module check | Allowlist the direct dependencies, and fail CI on any new direct dependency or native module. Track bundle size and strings per release. Run the App Privacy Report test. The Android `INTERNET` block is a strong backstop. |
| T31 | Tampering | **Build-time code**: Expo config plugins (`app.plugin.js`) and Babel plugins run on the EAS worker and can rewrite native projects. `babel-plugin-inline-import`, which Drizzle's Expo migrations setup needs, was last published on 2018-06-05 and Snyk rates it "Inactive", which makes it a takeover target. | L | M–H | Not listed | Pin it exactly, or replace it with a 20-line script that generates a TS module of migration SQL strings. In CI, run `npx expo prebuild --clean` and diff the generated manifest and plist against committed golden files. |
| T32 | Tampering | **GitHub Actions compromise**: a moved tag (tj-actions/changed-files, CVE-2025-30066), or a `pull_request_target` request plus cache poisoning (TanStack, May 2026) | L–M | M–H | CI on every push | Pin actions to full commit SHAs. Default `permissions: contents: read`. No `pull_request_target`. No secrets in pull-request jobs. `persist-credentials: false`. EAS builds only from protected tags. Dependabot for `github-actions`. |
| T33 | Spoofing | **Typosquats or look-alike packages**, for example an unscoped `expo-google-fonts-*` clone | L–M | H | `npx expo install` | Install only the exact names in §5, and check the publisher, age and downloads with `npm view` before adding anything. Socket typosquat alerts. |
| T34 | Info / compliance | **A third-party SDK arrives transitively**: analytics, ads, crash reporting, App Tracking Transparency, Firebase | L–M | H (store removal) | Native-module CI check; Families SDK audit per release | Concrete detection is in §6.3: autolinking list, `Podfile.lock`, the Gradle release classpath, a string scan of the binary, a privacy-manifest diff, and Play Console SDK insights. |
| T35 | Elevation | **Dev-server RCE** (CVE-2025-11953, Metro4Shell). Metro binds to all interfaces. Exploited from December 2025. | L | M (dev machine, which leads to keys) | Not covered | `npm explain @react-native-community/cli-server-api` should show it absent or at a fixed version. JFrog says Expo's CLI is not vulnerable. Use trusted networks only. |
| T36 | Tampering | Unpinned tooling: Maestro installed via `curl \| bash`; EAS CLI "latest" | L | M | Maestro 2.13.0 named; EAS CLI "latest" | Install Maestro 2.13.0 from the release asset and check its checksum. Pin `cli.version` in `eas.json` and use an exact `eas-cli@x.y.z` in CI. |
| T37 | Tampering | **A designer update to `themes.ts`**, which is copied verbatim into the bundle and is executable TS with helpers | L | M | "Never edited by app developers" (§9.1) | Review each replacement as code. Lint `src/theme/themes.ts` to forbid imports and globals other than types. |

### 3.7 Mockup only

| ID | STRIDE | Scenario | L | I | Mitigation |
| --- | --- | --- | --- | --- | --- |
| T38 | Tampering / Info | `ui_directions.html` loads 6 stylesheets from `cdn.jsdelivr.net` with **floating major ranges** (`@fontsource/atkinson-hyperlegible@5/400.css`, `@fontsource-variable/nunito@5`, and others), no `integrity` attribute, and no scripts. A compromised or changed package could deface the board or plant tracking beacons through CSS `url()`. Viewer IPs go to the CDN. It also loads Instrument Sans, which the app does not use. | L | L | Self-host the WOFF2 files and CSS (OFL fonts) next to the HTML. This is the complete fix, because SRI cannot cover font files referenced from inside the CSS. Otherwise pin exact versions and add `integrity` plus `crossorigin="anonymous"`. SRI cannot work with a floating `@5` range. Never ship the mockup. |

---

## 4. Specifications for the main mitigations

### 4.1 Restore (import) validation, to go in `src/db/backup/restoreJson.ts` and `schema-v1.ts`

1. **Before reading:**
   - Use `DocumentPicker` with `copyToCacheDirectory: true`.
   - Reject when `size` exceeds the cap. Set the cap at about 2× the largest plausible export, for example 64 MB, since a heavy user produces about 65 k attempts a year (§7.2).
   - Delete the cached copy when done.
   - Never accept `.db` or SQLite files, and never call `deserializeDatabaseAsync` on picked data.
2. **Parse:** use `JSON.parse` in `try/catch`. If parse time or memory is a concern on low-end Android, a compact array-of-arrays attempts encoding in `schemaVersion` 2 roughly halves the size.
3. **Shape:**
   - Top level must have exactly `format`, `schemaVersion`, `exportedAt`, `appVersion`, `profiles`, `gameCards`, `games`, `attempts` and `settings`. Reject unknown keys at every level.
   - Reject a `schemaVersion` newer than the app's (already planned).
   - Build validated rows as **fresh objects with only the known fields**. No `Object.assign` or deep merge of parsed objects, and reject `__proto__`, `constructor` and `prototype` keys.
   - Use a hand-written validator to avoid a new runtime dependency.
4. **Numbers:**
   - Every integer field must pass `Number.isSafeInteger`. This blocks `1e400` → `Infinity`, floats and NaN-like values.
   - IDs must be ≥ 1.
   - `*_ms` values must be 0–24 h.
   - `*_at` values must fall between 2026-01-01 and now + 1 day.
   - Points must be in {3, 0, −1}, and fact rows and columns 0–12.
5. **Strings:**
   - Normalise nicknames to NFC and check 1–16 user-perceived characters.
   - Reject C0 and C1 control characters, bidi controls (U+202A–202E, U+2066–2069) and zero-width characters (U+200B–200D, U+FEFF).
   - Nicknames must be unique, case-insensitive. **Add `UNIQUE (nickname COLLATE NOCASE)` to `profile`**, since A22 requires it but the schema lacks it.
   - Enum fields are checked against the same lists as the `CHECK` constraints.
6. **Counts:** at most 8 profiles (A22), and fixed caps for cards, games and attempts, for example 2,000,000 attempts.
7. **Referential integrity:**
   - Every `profile_id`, `game_id` and `card_id` must refer to a row in the file.
   - `(game_id, seq)` must be unique.
   - Each attempt's `profile_id` must equal its game's `profile_id`.
8. **Semantics:**
   - Parse each `config_json` and pass it through the engine's own `validateConfig()`. Recompute `configKey` and reject a mismatch.
   - Recompute `game.score` from the attempts of completed games (A23).
   - `settings`: whitelist `onboarding_done` and `last_profile_id` only. **Never import gate or cooldown state.**
9. **Write:**
   - Take an automatic pre-restore snapshot (the same file as an export) into app-private storage, kept 24 h for Undo.
   - Replace all data in one transaction. Before commit, run `PRAGMA foreign_key_check` and require it to return no rows.
   - Note that `expo-sqlite`'s `withExclusiveTransactionAsync` runs on a new connection where `PRAGMA foreign_keys` from the main connection does not apply. Prefer `withTransactionAsync` on the main connection, or rely on the explicit check.
10. **After commit:** run the startup read paths (Q1–Q8 per profile, and rendering of every card's config) before leaving the Data screen. Startup code also quarantines a card whose config fails to parse.
11. **Tests:**
    - fast-check (already a dev dependency) generates and mutates valid backups. The property is "valid → round-trips; invalid → rejected; DB unchanged; no throw".
    - Keep a golden folder of corrupt files (§6.6).

### 4.2 Deep links

```ts
// app/+native-intent.tsx: the app accepts no inbound links in production.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    return __DEV__ ? path : '/';
  } catch {
    return '/'; // never throw here (Expo docs)
  }
}

// gate return path: internal parent routes only, never an absolute URL
const PARENT_ROUTE = /^\/parent(?:\/(?:settings|data|privacy|profiles(?:\/new|\/\d+)?|setup\/\d+))?$/;
export const safeReturnTo = (p: unknown) =>
  typeof p === 'string' && PARENT_ROUTE.test(p) ? p : '/parent';
```

The Expo docs do not say whether `redirectSystemPath` runs on both cold and warm starts. A Maestro test for both cases is in §6.7. The `_layout` guard stays the real access check, as the docs advise.

### 4.3 CSV export

```ts
const FORMULA_START = /^[=+\-@\t\r\n＝＋－＠]/; // OWASP list incl. full-width forms
export const csvText = (v: string) =>
  `"${(FORMULA_START.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
export const csvNum = (n: number | null) => (n == null ? '' : String(n)); // keep numbers numeric
```

- Apply `csvText` to `profile`, `mode`, `config_key`, `game_status`, `problem` and `outcome`.
- Write CRLF line endings and a UTF-8 BOM, so Excel shows × and − correctly.
- Write to `Paths.cache/exports/`, delete after sharing, and sweep at startup.

### 4.4 `app.config.ts` hardening (sketch)

```ts
const profile = process.env.EAS_BUILD_PROFILE ?? 'development';
const isDev = profile === 'development';

export default {
  // ...
  plugins: [
    ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }],
    ['expo-dev-client', { addGeneratedScheme: isDev }],
    './plugins/withBackupRules',            // writes the two XML files below and sets the manifest attributes
  ],
  android: {
    allowBackup: true,                       // explicit (Android default is true)
    blockedPermissions: [
      'com.google.android.gms.permission.AD_ID',
      'android.permission.RECORD_AUDIO',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      ...(isDev ? [] : [
        'android.permission.INTERNET',       // every non-development profile, including preview and e2e
        'android.permission.ACCESS_NETWORK_STATE',
        'android.permission.ACCESS_WIFI_STATE',
        'android.permission.SYSTEM_ALERT_WINDOW',
      ]),
    ],
  },
  // no `updates`, no `runtimeVersion`
};
```

The blocklist is the first defence. CI's allowlist assertion on the built artifact (§6.2) is what you rely on.

```xml
<!-- res/xml/data_extraction_rules.xml (Android 12+) -->
<data-extraction-rules>
  <cloud-backup disableIfNoEncryptionCapabilities="true">
    <include domain="file" path="SQLite/" />   <!-- verify expo-sqlite's directory: adb shell run-as <pkg> ls files -->
  </cloud-backup>
  <device-transfer><include domain="file" path="SQLite/" /></device-transfer>
</data-extraction-rules>

<!-- res/xml/backup_rules.xml (Android 11 and lower; fullBackupContent) -->
<full-backup-content>
  <include domain="file" path="SQLite/" requireFlags="clientSideEncryption" />
</full-backup-content>
```

- Cache is never backed up, so export temp files in `Paths.cache` are excluded automatically.
- With `requireFlags`, Android 7–8.1 devices get no cloud backup unless you add an alternate resource. That is the privacy-preferring choice; the client should confirm it.

### 4.5 Package manager (P0, before the first `npx create-expo-app`)

```ini
# .npmrc (npm 11.10 or later)
ignore-scripts=true      # no dependency lifecycle scripts; explicit `npm run x` still works
min-release-age=7        # days; skip versions younger than a week
allow-git=none           # no git-URL dependencies
save-exact=true
engine-strict=true
```

- Confirm on the first EAS build that nothing needs an install script. Allowlist any package that does by rebuilding it explicitly.
- `min-release-age` affects resolution. `npm ci` installs the lockfile as it is, so apply the cooldown in Renovate (`minimumReleaseAge`) or Dependabot (`cooldown`) as well.
- pnpm 11 is an alternative with stronger defaults: `minimumReleaseAge` of 1 day, `strictDepBuilds`, `blockExoticSubdeps` and the new `allowBuilds` map.

---

## 5. Dependency risk

### 5.1 Libraries named in the plan

Advisories are as of 2026-12-05 and refer to direct vulnerabilities in the Snyk database unless stated otherwise. "Cached" means the Snyk page was served as a stored copy with that retrieval date. **None of this covers transitive dependencies**, which only `osv-scanner` or `npm audit` on the real lockfile can do.

| Package | Planned version | Use | Advisories affecting the planned version | Maintenance | Action |
| --- | --- | --- | --- | --- | --- |
| expo | SDK 58 | runtime | None. Snyk lists 1 historical issue, not affecting 58.x (latest 58.1.0, 2026-11-26; cached 2026-11-30). | Active (Expo) | `npx expo install --check` each phase |
| react-native | 0.88 | runtime | None. Snyk: 1 historical, not in 0.88.1 (cached 2026-11-17). isitpatched: none for 0.88.1 (synced 2026-11-25). | Active (Meta) | Use 0.88.1 or later |
| react | 19.3.0 | runtime | Not checked on its own. The RSC CVEs (CVE-2025-55182 and others) are in `react-server-dom-*`. Expo says native-only apps are not affected. | Active | `npm explain react-server-dom-webpack` should be absent or patched (in earlier SDKs it came in through expo-router and jest-expo) |
| expo-router | SDK-matched | runtime | None (latest 58.0.34, 2026-12-02) | Active | §4.2 lockdown |
| expo-sqlite | SDK-matched | runtime | None (latest 58.0.18, 2026-11-17). **The bundled SQLite version is not documented: unverified.** SQLite CVE-2025-6965 (fixed in 3.50.2) needs attacker-controlled SQL, so it does not apply with bound parameters. | Active | Log `select sqlite_version()` in a test build |
| expo-file-system | SDK-matched | runtime | None (58.0.16, 2026-12-02) | Active | Exports go to the cache directory |
| expo-document-picker | SDK-matched | runtime | None (58.0.5, 2026-11-11) | Active | §4.1 |
| expo-sharing | SDK-matched | runtime | None (58.0.24, 2026-11-26) | Active | Check FileProvider paths |
| expo-audio | SDK-matched | runtime | None (58.0.9, 2026-10-13; cached 2026-10-19). **Config risk:** microphone, `RECORD_AUDIO` and background playback are on by default. | Active | §4.4 flags |
| expo-crypto | SDK-matched | runtime | None (58.0.7, 2026-10-16; cached 2026-10-24) | Active | — |
| expo-dev-client | SDK-matched | dev builds | None (58.0.22, 2026-11-26). Generated URL scheme on by default. | Active | `addGeneratedScheme: isDev` |
| expo-font, expo-splash-screen, expo-status-bar, expo-haptics, expo-keep-awake | SDK-matched | runtime | **Not individually checked: unverified** | Active | osv-scanner |
| react-native-reanimated | 4.7.1 | runtime | None. The one known issue, CVE-2022-24373 (ReDoS), affects versions before 2.10.0. Snyk shows 4.8.x as latest. | Active (Software Mansion) | Keep the `expo install` choice |
| react-native-worklets | 0.13.x | runtime | None for 0.13.x. **CVE-2026-97724** (prototype-pollution DoS, CVSS 4.0 5.3) affects versions before 0.12.2, published 2026-09-25. Snyk shows 0.13.2 clean; latest 0.14.1. | Active | Stay at 0.12.2 or later |
| react-native-svg | 15.16.0 | runtime | None (Snyk cached 2026-09-07 listed 15.15.5 as latest, so 15.16.0 is not individually confirmed) | Active | Re-check on the lockfile |
| react-native-gesture-handler | SDK-matched | runtime | None (3.5.1, 2026-12-01) | Active | — |
| react-native-safe-area-context | SDK-matched | runtime | None (5.11.1, 2026-11-03) | Active | — |
| react-native-screens | SDK-matched | runtime | None (4.31.0, 2026-12-04) | Active | — |
| zustand | 5.0.16 | runtime | None. **Snyk lists 5.1.0 (2026-11-06) as latest; the plan's "verified 5.0.16" may be stale.** (Cached 2026-11-25.) | Active (pmndrs) | Verify the version |
| drizzle-orm | "0.45.x" | runtime | **CVE-2026-39356 / GHSA-gpj5-g38j-94v9** (High 7.5): SQL injection via `sql.identifier()`/`.as()`, affecting versions before 0.45.2 and 1.0.0-beta.2 to before beta.20, published 2026-04-08. | Active; 1.0 RC churn | **Pin 0.45.2 or later exactly.** The 1.0.0-rc builds come after beta.20; verify before adopting. |
| drizzle-kit | "0.45.x" (**wrong**: drizzle-kit's own line is 0.31.x, latest 0.31.11 on 2026-09-21, and 1.0.0-rc.6) | dev | None. Pulls in `@esbuild-kit/esm-loader`, whose repo is archived, last published 2023-09-17. Older trees pulled esbuild versions flagged by GHSA-67mh-4wv8-2f99 (esbuild ≤0.24.2 dev-server CORS; dev-only). | Active; stale transitive | Fix the plan's version; check `npm explain esbuild` |
| babel-plugin-inline-import | not listed (needed for Drizzle's Expo migrations) | build | None. **Last release 3.0.0 on 2018-06-05, Snyk "Inactive".** | Inactive | Pin, or replace (T31) |
| @expo-google-fonts/atkinson-hyperlegible, /nunito, /lexend, /fredoka | latest | runtime assets | None for /nunito (0.4.2, 2025-09-17). **The other three are unverified.** Static font data. | Low churn | Pin exactly |
| jest-expo | SDK-matched | dev | None (58.0.16, 2026-11-26) | Active | — |
| jest | latest | dev | **Not individually checked**; the transitive dev tree usually carries low-severity advisories | Active | osv-scanner, triage dev-only |
| @testing-library/react-native | latest | dev | None (14.1.1, 2026-12-01) | Active | — |
| fast-check | latest | dev | None (4.10.2, 2026-09-19; cached 2026-10-01) | Active | Also use it to fuzz restore |
| better-sqlite3 | latest | dev (Node tests) | None (13.2.0, 2026-11-14; cached 2026-11-28). **Needs a native build or install script.** | Active | The only allowlisted rebuild, in CI only |
| eas-cli | "latest" | tool | None (28.2.0, 2026-12-05). Expo's 2024 EAS Submit RCE was fixed server-side, and users were asked to rotate ASC keys. | Active | Pin `cli.version` |
| @expo/cli (via expo) | — | tool | None (58.1.23, 2026-12-02) | Active | — |
| @react-native-community/cli(-server-api) | transitive, if present | tool | **CVE-2025-11953** (Critical 9.8; exploited from December 2025). Fixed in 20.0.0, 19.1.2 and 18.0.1. Expo's own CLI is not affected (JFrog). | Active | `npm explain` |
| Maestro CLI | 2.13.0 | tool (not npm) | **Not checked: unverified** | Active | Pinned release plus checksum |
| @fontsource/* via jsDelivr (mockup) | `@5` ranges | mockup | Not checked | Active | Self-host (T38) |

### 5.2 Kids-policy note on the tree

The planned set is Expo modules, Software Mansion libraries, zustand and drizzle. None of these ships analytics, ads or crash SDKs. The realistic ways for a kids-policy problem to get in are:

- (a) default config-plugin behaviour, as with `expo-audio`;
- (b) a later "small" addition, such as a store-review prompt, a WebView, crash reporting or notifications;
- (c) a compromised version (§5.3).

The CI denylist and the binary scan in §6.3 cover all three.

### 5.3 npm supply-chain incidents 2025–2026 and what they imply

| When | Incident | Technique | Relevance here |
| --- | --- | --- | --- |
| 2025-03 | tj-actions/changed-files (CVE-2025-30066) | GitHub Action tags repointed; CI secrets dumped to logs | Pin actions by SHA (T32) |
| 2025-06 | GlueStack `@react-native-aria/*` and others (about 1 M weekly downloads) backdoored (from search-result headlines in SecurityWeek and BleepingComputer; articles not opened) | Hijacked publishing | React Native ecosystem; cooldown and Socket |
| 2025-09-08 | **chalk, debug and 16 others** (about 2 B weekly downloads) after the maintainer was phished via `npmjs.help` | Malicious versions with a browser wallet drainer; live about 2 h | Deep transitive dependencies of Metro, Babel, Jest and Expo CLI. A 7-day cooldown would have skipped them. Phishing-resistant MFA (T27). |
| 2025-09-15/16 | **Shai-Hulud** (@ctrl/tinycolor and hundreds more) | postinstall, TruffleHog secret harvesting, self-propagation using stolen npm tokens, public "Shai-Hulud" repos | `ignore-scripts`; no tokens on dev machines |
| 2025-11-24 | **Shai-Hulud 2.0, "The Second Coming"** (about 25 k repos) | **preinstall** (`setup_bun.js`); backdoor via a self-hosted runner; wipes the home directory if exfiltration fails | Same, plus CI isolation |
| 2025-11 | CVE-2025-11953 Metro dev server RCE (a vulnerability, not malware) | Unauthenticated POST to `/open-url`; Metro binds 0.0.0.0 | T35 |
| 2025-12 | React Server Components RCE (CVE-2025-55182) | Server-side | Native-only Expo apps not affected; check `react-server-dom-webpack` |
| 2026-03-16 | **`react-native-international-phone-number@0.11.8`, `react-native-country-select@0.3.91`** (GlassWorm) | preinstall `install.js`; Solana-memo C2; steals npm and GitHub tokens and wallets | **Directly in the RN ecosystem**; cooldown and `ignore-scripts` |
| 2026-03 | axios 1.14.1 / 0.30.4 backdoored after social engineering (reported in a vendor summary; not independently verified here) | Maintainer account | Very common transitive dependency |
| 2026-05-11 to 19 | **Mini Shai-Hulud**: TanStack (42 packages), @antv (323 packages), others. npm invalidated write-capable granular tokens on 2026-05-19. | `pull_request_target` plus Actions cache poisoning; OIDC token pulled from runner memory; **malicious versions published through legitimate trusted publishing, so they carry valid provenance** | Provenance does not prove safety; Actions hardening (T32) |
| 2026-06-01 to 05 | **Miasma** (Red Hat packages with forged SLSA provenance); **"Phantom Gyp"**: a `binding.gyp` `<!(…)` command expansion runs during install **with no lifecycle script**. Also repo-config payloads (`.mcp.json`, IDE configs) that run when a repo is opened in AI coding tools (vendor summary). | node-gyp configure phase; editor and agent hooks | `--ignore-scripts` blocks npm's implicit node-gyp build, but a later bare `npm rebuild` runs it, so rebuild only named packages. Review `.claude/`, `.cursor/`, `.vscode/` and `.mcp.json` in diffs. |
| 2026-08-04 | **ChainDrop**: over 400 packages, including `keyv@6.0.0`, `flat-cache@6.1.24`, `file-entry-cache@11.1.6` and `cache-manager@7.2.10` | preinstall `setup.mjs` plus a Bun payload; harvests the GitHub Actions runner and gh CLI; abuses trusted publishing; injects `.claude/` and `.vscode/` files | flat-cache and file-entry-cache are typical transitive dependencies of lint tooling, so check the ESLint tree with `npm explain`. Microsoft recommends npm CLI v12 plus `min-release-age`. |
| Platform responses | npm 11.10.0 (2026-02) added `min-release-age` (in days) and `--allow-git`. pnpm 11 defaults to `minimumReleaseAge` of 1 day, `strictDepBuilds` and `blockExoticSubdeps`. npm staged publishing is in preview. Classic and 2FA-bypassing tokens have been revoked. | — | Adopt in P0 (§4.5) |

Defences these incidents point to:

1. Block dependency install and build scripts by default, with an explicit allowlist.
2. A release-age cooldown of at least 7 days.
3. Lockfile plus `npm ci` plus exact pins.
4. `npm audit signatures`, while remembering that provenance proves where a package came from, not that it is safe.
5. A behavioural scanner such as Socket on every lockfile change.
6. SHA-pinned, least-privilege CI with no `pull_request_target`.
7. No long-lived tokens on developer machines, and phishing-resistant MFA.
8. Treat any machine that installed a compromised version as compromised: rotate everything from a clean host.
9. Review editor and agent config files in diffs.

---

## 6. Verification plan (once code exists)

### 6.1 Dependencies and supply chain (every PR and nightly)

- `npm ci` with `ignore-scripts` from `.npmrc`, then `npm rebuild better-sqlite3` in the test job only.
- `osv-scanner scan source -r .`, or `osv-scanner --lockfile=package-lock.json`. Fail on High or Critical in runtime dependencies, and triage dev-only findings.
- `npm audit --omit=dev --audit-level=high` as a blocking check; full `npm audit` reported for information.
- `npm audit signatures` checks registry signatures and provenance.
- **Socket** GitHub app, or `socket npm ci`, alerting on new install scripts, network or shell access, typosquats, maintainer changes and obfuscation.
- Renovate (`minimumReleaseAge: "7 days"`, Expo SDK packages grouped, upgrades only between phases), or Dependabot with `cooldown`. Dependabot also updates `github-actions`.
- A lockfile lint script: every `resolved` URL must be `https://registry.npmjs.org/…` and every entry must have a `sha512` integrity. No git or tarball URLs.
- Direct-dependency allowlist diff: CI fails on any new direct dependency.
- `npm explain` must show the following absent or fixed: `@react-native-community/cli-server-api`, `react-server-dom-webpack`, `esbuild`, `keyv`/`flat-cache`/`file-entry-cache`.
- `npx expo install --check` and `npx expo-doctor`.

### 6.2 Native configuration (every build profile; in CI after `npx expo prebuild --clean`, and on the built artifacts)

- **Android (AAB/APK):**
  - Read the manifest with `bundletool dump manifest --bundle app.aab` or `aapt2 dump xmltree app.apk --file AndroidManifest.xml`, and list permissions with `aapt2 dump permissions`.
  - The permission set must equal the allowlist: `VIBRATE`, plus the AndroidX `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, plus `INTERNET` only in `development`.
  - `android:debuggable` is absent or false. `usesCleartextTraffic` is not true. No network security config permits cleartext.
  - `allowBackup="true"`, `dataExtractionRules` and `fullBackupContent` are present.
  - List every `exported="true"` component. Expect only the launcher activity, whose intent filters are MAIN/LAUNCHER and the one app scheme. No `exp+…` scheme in production.
  - Every FileProvider is `exported="false"`. Review the paths XML.
- **iOS (IPA):**
  - Read `Info.plist` with `plutil -p Payload/*.app/Info.plist`.
  - No `NS*UsageDescription` keys, no `UIBackgroundModes`, no `NSAllowsArbitraryLoads`, no `NSLocalNetworkUsageDescription` or `NSBonjourServices`, and no `UIFileSharingEnabled` or `LSSupportsOpeningDocumentsInPlace`.
  - `CFBundleURLTypes` has only the app scheme, and `ITSAppUsesNonExemptEncryption` is false.
  - Check entitlements with `codesign -d --entitlements :- Payload/*.app`: no iCloud, app groups, push or associated domains.
- **Privacy manifest:**
  - Run Xcode Organizer → Archive → *Generate Privacy Report* on the release archive. It aggregates the app's and every pod's `PrivacyInfo.xcprivacy`.
  - Expect `NSPrivacyTracking` false, no tracking domains and no collected data types.
  - Required-reason API entries should match real use, for example UserDefaults, system boot time and file timestamps. Confirm the reason codes against Apple's current list.
  - Commit the report as a golden file and diff it each release.

### 6.3 SDK and kids-policy scan (each release candidate)

- `npx expo-modules-autolinking resolve --platform android` and `--platform ios`, diffed against the approved native-module list (extends §11.5).
- The `Podfile.lock` pod list, and `./gradlew :app:dependencies --configuration releaseRuntimeClasspath`.
- Fail on `firebase`, `crashlytics`, `sentry`, `play-services-ads`, `play-services-measurement`, `appsflyer`, `adjust`, `branch`, `amplitude`, `segment` or `facebook`.
- String-scan the binary for `AdSupport`, `ASIdentifierManager`, `AppTrackingTransparency`, `advertisingIdentifier`, `GADApplicationIdentifier`, `EXUpdates` and `expo.modules.updates`.
- Check the SDK information the Play Console shows for the uploaded bundle.

### 6.4 MobSF static analysis

Run self-hosted MobSF (Docker) on the release AAB/APK and IPA.

- **Real findings to act on:** exported components, backup and debug flags, cleartext config, hard-coded secrets, permissions, and the tracker list.
- **Expected for this design (document and accept):** no certificate pinning (there is no network), no root or jailbreak detection, Hermes bytecode.

### 6.5 Runtime "zero network" proof

- **iOS:** turn on App Privacy Report (Settings → Privacy & Security → App Privacy Report) on a test device. Run the full Maestro suite plus manual export and restore. The app must show **no** network activity. As a second check, run the session through mitmproxy or Charles with the device proxied: no requests.
- **Android:** the production build has no `INTERNET`. The airplane-mode E2E (§13.3 flow 7) is already planned. Also run once with networking on and confirm no sockets (`adb shell cat /proc/net/tcp*` for the app's UID).

### 6.6 Manual review of export and import

- **Export:**
  - Files appear only under the cache directory and are gone after sharing and after a restart.
  - The JSON contains only documented keys.
  - Open the CSV in Excel, LibreOffice and Google Sheets with test nicknames `=1+1`, `@SUM(1)`, `+1`, `-1+2`, a tab-prefixed value and a full-width `＝1`. All must show as text.
- **Import corpus:** every file must be rejected with no change and no crash.
  - Files: 0 bytes; binary; 200 MB; 100 k levels of nesting.
  - Header problems: wrong `format`; newer `schemaVersion`.
  - Numbers: `1e400`; float, negative or duplicate IDs; a score mismatch.
  - Structure: orphan attempts; unknown keys; `__proto__` keys.
  - Strings: a nickname of 17 characters, or with bidi, zero-width or control characters; duplicate nicknames.
  - Config and settings: `config_json` with NPC average 0, empty ops or Countdown 0 s; settings with a gate cooldown far in the future.
- **Round trip:** export → delete all → restore gives identical Q1–Q8 results (planned). After a restore, kill and relaunch, then open every card and fact map.

### 6.7 Gate and deep links (Maestro plus shell)

- Every parent route opened by URL while locked lands on the gate. Use `adb shell am start -a android.intent.action.VIEW -d "<scheme>://parent/data"` and `xcrun simctl openurl booted "<scheme>://parent/data"`, with the app both cold and warm.
- `<scheme>://gate?returnTo=https://example.com` opens no browser.
- The cooldown survives killing the app and escalates. The unlock clears on background and after 5 min idle.
- The destructive-action re-challenge appears. Undo restores the snapshot.

### 6.8 Logs and backups

- `adb logcat | grep -i reactnativejs` and iOS Console.app during a full production-build flow show no nicknames or rows.
- **Android backup:** use `adb shell bmgr backupnow <pkg>` with a test Google account, or the local transport, and confirm only `files/SQLite/*` is included.
- **iOS backup:** take an encrypted Finder backup and confirm the exports folder is absent.

### 6.9 Accounts (quarterly and before each release)

- MFA is on for Apple, Google, Expo and GitHub.
- Review the App Store Connect and Play Console user lists.
- Rotate the ASC key and `EXPO_TOKEN`.
- Confirm the keystore copy can be restored.
- Check domain auto-renew and registrar lock.

---

## 7. Prioritised action list

| # | Task | Milestone | Effort |
| --- | --- | --- | --- |
| 1 | **Package-manager hardening.** `.npmrc` (`ignore-scripts`, `min-release-age=7`, `allow-git=none`, `save-exact`). `npm ci` everywhere, EAS included. Named-package rebuild only. Commit the lockfile. Pin `drizzle-orm` to 0.45.2 or later and fix the drizzle-kit version. Pin or replace `babel-plugin-inline-import`. | P0 | 0.5 d |
| 2 | **Account and credential hardening.** Phishing-resistant MFA on Apple, Google and GitHub; MFA on Expo; recovery codes offline. Expo robot token as a GitHub environment secret with a reviewer. EAS env vars as "secret". Play App Signing plus an offline keystore copy. Play service account limited to testing tracks. Managed or manual publishing. Registrar lock on the policy domain. | P0 (store parts in P8) | 0.5 d |
| 3 | **Native permission lockdown.** `expo-audio` flags off. Extended `blockedPermissions`. `INTERNET` blocked in every non-development profile. Explicit `allowBackup`. `addGeneratedScheme: isDev`. No `updates` key. | P0 | 0.5 d |
| 4 | **CI supply-chain and config guardrails** (moved from P6 to P0). SHA-pinned Actions with `contents: read`. osv-scanner, `npm audit signatures` and Socket. Renovate or Dependabot with cooldown. Direct-dependency and native-module allowlists. Lockfile lint. Prebuild manifest and plist golden diff. Wider lint: network sinks, SQL template ban, `no-console` plus `log()`, `Linking` only in the parent area. | P0 (lint rules in P0–P2) | 1 d |
| 5 | **Deep-link lockdown.** `+native-intent.tsx`, the `returnTo` allowlist, guard re-check on focus and timer expiry, and Maestro deep-link tests (cold and warm). | P3 | 0.5 d |
| 6 | **Gate hardening.** Escalating persisted cooldown. Re-challenge before Delete all, Restore, Delete profile, Reset and Export. 24 h undo snapshot. Accessibility label check. Client decides on an optional PIN (open question). | P3 | 1 d |
| 7 | **Restore validator** per §4.1, with fast-check fuzzing, a corrupt-file corpus, a pre-restore snapshot, the FK check, a startup safe mode and the `UNIQUE` nickname constraint (migration 0001). | P6 (the constraint in P0) | 1.5 d |
| 8 | **Export hygiene.** CSV neutralisation and RFC 4180 quoting. Cache-directory files with cleanup. Export notice. Consistent raw-DB recovery export. | P6 | 0.5 d |
| 9 | **Backup rules.** The `withBackupRules` config plugin (Android, with the encryption requirement). WAL checkpoint on background. iOS file-sharing keys asserted absent. Privacy-policy wording updated, including inbound support email. | P6 | 0.5 d |
| 10 | **Release verification gate.** Artifact permission, plist and entitlement assertions. Privacy-report diff. SDK and binary scan. MobSF. App Privacy Report and proxy zero-network run. Log and backup checks. | P7 (automated parts set up in P6) | 1 d |

The total is about **7.5 developer-days**. About 1.5 d of that overlaps work the plan already has: the §11.5 permission and native-module checks, the P6 dependency audit script and the airplane-mode E2E. **Net addition: about 6 days.** Either add them to the phases as tagged, or take them from the 4-day contingency and add the remaining 2 days. Items 1–4 must happen before the first `npm install`, because the supply-chain exposure starts on day one.

---

## 8. Gaps in the current plan (detail)

1. **`expo-audio` defaults** (`RECORD_AUDIO`, the microphone usage string, the media-playback foreground service, the iOS `audio` background mode) are not configured. They conflict with §11.3, §11.4 item 2 ("No … audio") and §11.5.
2. **The Android permission strategy is a blocklist** (`AD_ID`, plus `INTERNET` in production) rather than an asserted allowlist on the merged artifact. §11.5's CI check should assert the exact set.
3. **`INTERNET` is blocked only when `EAS_BUILD_PROFILE === 'production'`.** The `preview` builds testers use and the `e2e` build therefore differ from what ships. Only `development` needs Metro.
4. **"Cannot even request internet access" is Android-only.** iOS relies on lint and dependencies, and the lint rule misses `Image` URIs, download APIs, `useFonts` URLs and `EventSource`. There is no runtime zero-network check on iOS.
5. **Supply chain.** Only the lockfile and the Drizzle pin are covered. The dependency audit sits in P6. There is nothing on install scripts, cooldowns, signature or provenance checks, behavioural scanning, Actions pinning, or the fact that **EAS workers hold signing credentials while running `npm ci`**.
6. **No account or credential security plan**: MFA, robot tokens, EAS secret visibility, keystore copy, service-account scope, managed publishing, or the policy domain.
7. **Deep links.** There is a guard and a test, but no `+native-intent` lockdown, no `returnTo` validation, and nothing about the dev client's generated scheme in release builds.
8. **Restore** is specified only as "validates every row". Missing: size cap, safe integers, string rules, settings whitelist (gate state), `config_json` re-validation, score recomputation, FK check (and the `withExclusiveTransactionAsync` pragma caveat), pre-restore snapshot, crash-loop safe mode and fuzz tests.
9. **CSV export** has no formula-injection neutralisation or quoting rules.
10. **The export file location and cleanup** are unspecified. Writing to Documents would put exports into iCloud backups.
11. **OS backups** are accepted (fine) but there are no backup rules (include only the DB, require encryption) and no WAL checkpoint.
12. **Logging and crash-report hygiene** are missing: release `console.*`, and user data in error messages reaching platform crash reports.
13. **Gate strength** against 9–12-year-olds is not discussed. Destructive actions have only a hold-to-confirm, and there is no undo.
14. **Version precision.** drizzle-kit is listed as "0.45.x" but its line is 0.31.x / 1.0 RC. drizzle-orm needs 0.45.2 or later (CVE-2026-39356). zustand 5.0.16 vs 5.1.0 on Snyk. `babel-plugin-inline-import` (inactive since 2018) is an unlisted dependency. EAS CLI and Maestro install are unpinned.
15. **Schema:** A22's unique nickname is not enforced (no `UNIQUE`).
16. **Privacy policy:** no wording on what happens to exports parents send to support. COPPA's written security programme applies only to operators that collect children's personal information. This document plus §7 can serve as a lightweight equivalent; have counsel confirm.

---

## Sources (opened 2026-12-05)

Advisories and vulnerability data:
- Drizzle ORM CVE-2026-39356 (GitLab Advisory DB): https://advisories.gitlab.com/npm/drizzle-orm/CVE-2026-39356/
- react-native-worklets CVE-2026-97724 (OSV): https://osv.dev/vulnerability/CVE-2026-97724
- CVE-2025-11953 React Native CLI (JFrog): https://jfrog.com/blog/cve-2025-11953-critical-react-native-community-cli-vulnerability
- GHSA-399j-vxmf-hjvr (OSV): https://osv.dev/GHSA-399j-vxmf-hjvr
- Metro4Shell exploited in the wild (SecurityWeek): https://www.securityweek.com/critical-react-native-vulnerability-exploited-in-the-wild/amp/
- Expo and React Server Components CVEs: https://expo.dev/changelog/mitigating-critical-security-vulnerability-in-react-server-components
- Expo EAS Submit security notice: https://expo.dev/blog/security-notice-for-eas-submit
- Snyk package pages (direct vulnerabilities), for example https://security.snyk.io/package/npm/expo-sqlite, https://security.snyk.io/package/npm/zustand, https://security.snyk.io/package/npm/react-native-svg, https://security.snyk.io/package/npm/drizzle-kit/versions?page=1, https://security.snyk.io/package/npm/babel-plugin-inline-import, plus the same URL pattern for each package in §5.1
- isitpatched, React Native 0.88.1: https://isitpatched.com/react-native/0.88.1
- drizzle-kit and the archived esbuild-kit dependency: https://dev.to/piiiico/drizzle-kit-has-82m-weekly-downloads-and-ships-an-archived-dependency-with-1-publisher-2jh9

Supply-chain incidents and defences:
- chalk/debug compromise (The Register): https://www.theregister.com/2025/09/08/dev_falls_for_phishing_email
- Shai-Hulud v1 and v2 (Unit 42): https://unit42.paloaltonetworks.com/npm-supply-chain-attack/
- React Native phone-number packages, GlassWorm (Aikido): https://aikido.dev/blog/glassworm-strikes-react-packages-phone-numbers
- Mini Shai-Hulud and npm token invalidation (Socket): https://socket.dev/blog/npm-invalidates-tokens-mini-shai-hulud
- Phantom Gyp / binding.gyp worm (Snyk): https://snyk.io/blog/node-gyp-supply-chain-compromise-self-propagating-npm-worm-binding-gyp/
- ChainDrop (Microsoft): https://www.microsoft.com/en-us/security/blog/2026/08/04/chaindrop-supply-chain-compromise-anatomy-self-propagating-worm/
- ChainDrop package list (Datadog): https://securitylabs.datadoghq.com/articles/npm-worm-compromises-popular-npm-packages/
- 2026 npm worm timeline (vendor summary; used only where noted): https://pulse.adyog.com/insights/npm-worm-wave-2026
- npm `min-release-age` (npm 11.10.0): https://dev.classmethod.jp/articles/npm-v11-min-release-age/ and https://socket.dev/blog/npm-introduces-minimumreleaseage-and-bulk-oidc-configuration
- pnpm 11 security defaults: https://pnpm.io/blog/releases/11.0
- tj-actions CVE-2025-30066 (CISA): https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-github-action-cve-2025-30066

Platform documentation:
- expo-audio config plugin defaults (SDK 58): https://docs.expo.dev/versions/v58.0.0/sdk/audio/
- Expo app config (`allowBackup`, `blockedPermissions`, `scheme`, `privacyManifests`): https://docs.expo.dev/versions/latest/config/app/
- Expo permissions guide: https://docs.expo.dev/guides/permissions
- expo-router native intent: https://docs.expo.dev/router/advanced/native-intent/
- expo-dev-client (`addGeneratedScheme`): https://docs.expo.dev/versions/v58.0.0/sdk/dev-client/
- expo-sqlite (SDK 58): https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/
- EAS environment variables: https://docs.expo.dev/eas/environment-variables/
- Android Auto Backup: https://developer.android.com/identity/data/autobackup
- OWASP CSV Injection: https://owasp.org/www-community/attacks/CSV_Injection
- Apple App Privacy Report: https://support.apple.com/102188
- Renovate minimum release age: https://docs.renovatebot.com/key-concepts/minimum-release-age/

Not re-verified in this session, and therefore not used as facts above: the July 2025 eslint-config-prettier compromise and the August 2025 nx "s1ngularity" incident. Check them if they matter to the toolchain.
