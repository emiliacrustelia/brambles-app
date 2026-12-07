# Error Telemetry — Options for Review

Dec 5, 2026 · @Emilia

## Decision (2026-12-06)

**The client adopted O1 for v1: 7 dev-days added to the plan.** The app stays fully offline, and the approved no-network and permission-allowlist decisions (S2, A17, A38) stand unchanged. Network telemetry (O2, O3 and O4) is deferred to a later productization plan. The options below are kept as written; where the recommendation below differs, this decision governs. The design is in the main plan: [§6.13 Error diagnostics (no network)](https://claude.ai/artifact/7PSeCtDFyh6P6zsnes7oM6).

The client's answers to the decision questions, recorded as direction for the productization plan and not built in v1:

1. The store version sends data over the network only if the parent consents.
2. Consent is asked once, in the gated parent area.
3. No device identifier of any kind.
4. Sentry is used nowhere, not even in development builds.
5. AWS data is used for alarms only. AWS account administration is to be discussed later.
6. A firewall (WAF) comes later.
7. 7 days are added to the plan (O1).
8. No legal review now; it will be reviewed later.

## Summary

**Recommendation: O4, in two steps.** Step 1, before launch: store-native crash data plus an on-device diagnostics log that a parent can send (O1), and a first-party AWS pipeline that runs only in development, preview and TestFlight/internal builds. Production stays offline, so no approved decision changes for production; A38 changes only to allow the network in preview and e2e builds. Step 2, after counsel review: parents can opt in to minimal anonymous error reports from production.

Any option that uploads from production builds ends three current promises: the "Data Not Collected" App Store label, the Android release build without `INTERNET` (A17, A38), and the "we collect nothing" COPPA position (§11.1).

| Option | What it is | Network in production | Effort (dev-days) | Running cost per month | Compliance change |
| --- | --- | --- | --- | --- | --- |
| O1 Store-native + local | Organizer and Play vitals; MetricKit and ApplicationExitInfo read into an on-device log; parent sends a report through the share sheet | None | 7 | $0 | None expected |
| O2 First-party AWS | Anonymous events → edge with throttling or WAF → Lambda → CloudWatch Logs, metrics and alarms | Yes, one host | 12 (14 with native diagnostics) | About $1–5; $9–13 with WAF | Large: label, Data safety, COPPA notice; S2, A17, A38 reopened |
| O3 Crash SDK (Sentry) | Sentry React Native SDK, hosted or self-hosted | Yes, Sentry | 6 hosted, 9 self-hosted | $0–29 hosted; about $130–180 self-hosted (estimate) | Largest: a third-party SDK in a kids app; Sentry's terms exclude COPPA-protected data |
| O4 Hybrid by environment | O1 everywhere; O2 at full detail in non-production builds; minimal O2 in production behind a parent's choice | Step 1: none. Step 2: after a parent opts in | 14.5 (Step 1) + 1 (Step 2) | About $0–2 in Step 1; as O2 in Step 2 | Step 1: none for production. Step 2: as O2, smaller scope |

Effort is counted against the plan's 44-day estimate. Costs use AWS and vendor list prices for 1k–50k installs at a few error events each (arithmetic in O2).

Four findings drive the ranking:

- **Apple Kids Category.** Guideline 1.3 says Kids apps "should not include third-party analytics"; "limited cases" are allowed only if the service sends no identifiable information and no "device, network, or other information" that could identify users or devices ([guidelines](https://developer.apple.com/app-store/review/guidelines/)). Stored telemetry counts as "collected" for the privacy label ([app privacy details](https://developer.apple.com/support/app-privacy-on-the-app-store)).
- **Google Play Families.** Child-only apps "must not contain any APIs or SDKs that are not approved for use in primarily child-directed services" ([Families policy](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en)). Google's only published self-certified list covers ads SDKs; Sentry, Crashlytics and BugSnag are not on it ([list](https://support.google.com/googleplay/android-developer/answer/12955712?hl=en-AU)).
- **COPPA.** An IP address or install ID is a persistent identifier, which is personal information. The internal-operations exception allows collecting one without parental consent, solely to maintain the service and protect its security, if the privacy notice names those operations and the safeguards ([16 CFR 312](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312)).
- **Sentry's terms** forbid sending "Sensitive Personal Information", defined to include information protected by COPPA ([terms](https://sentry.io/legal/terms/)).

This is an options paper for review, not legal advice. Confirm the COPPA, App Store and Google Play conclusions with counsel before any build that uploads data ships.

## Goals and non-goals

The goal is error and health telemetry: knowing, per build and per environment, whether the app fails in ways the developer did not intend, and whether development-only code or settings reached any environment, including production.

Goals:

- Detect I/O errors, permission errors, uncaught exceptions, render errors, native crashes, ANRs and hangs in every environment: development, preview, e2e, TestFlight / Play internal, and production.
- Tie each failure to one exact build (app version, build number, git SHA, EAS build ID), so a regression points to a commit.
- Alert on anything that must never happen in production, such as `__DEV__` code running or a build-provenance mismatch.
- Keep children's data on the device: telemetry carries error codes and code locations, never game content.
- Fail safe: telemetry never blocks play, never crashes the app, and works offline.

Non-goals:

- No behavioural or product analytics: no screen views, taps, session lengths, retention, funnels or feature usage.
- No tracking of children or households: no advertising IDs, device IDs, persistent install IDs or IP-based location.
- No performance monitoring beyond crashes, hangs and ANRs in v1. Battery and frame metrics stay with the §12 MetricKit and Organizer plan.
- No remote control of the app beyond the telemetry kill switch and sampling rate: no remote config and no OTA updates (A17).
- No session replay, screenshots or view hierarchies.

## Error taxonomy

The app's errors fall into seven classes. Each error the app's own code raises is a typed constant, so the code is the main fingerprint and no message text has to travel.

| Class | Examples in this app | Captured by | Example codes |
| --- | --- | --- | --- |
| I/O | `openDatabaseSync` fails on a corrupt or unreadable file; `migrate()` fails before the splash hides (§6.7); an attempt insert in the write queue fails with `SQLITE_FULL` (disk full), `SQLITE_IOERR` or `SQLITE_BUSY`; the game-completion transaction rolls back; `PRAGMA quick_check` or the post-restore foreign-key check fails; an export cannot be written to, or cleaned from, the cache directory; a restore file is unreadable, over the 64 MB cap or unparseable; a font or sound asset fails to load; an iOS disk-write exception | Repository and file adapters wrap every call and rethrow typed errors; MetricKit for disk-write exceptions | `DB_OPEN_FAILED`, `DB_MIGRATION_FAILED`, `DB_WRITE_FULL`, `DB_WRITE_IO`, `DB_TX_ROLLBACK`, `DB_INTEGRITY`, `EXPORT_WRITE_FAILED`, `RESTORE_READ_FAILED`, `ASSET_LOAD_FAILED`, `IOS_DISK_WRITE_EXCEPTION` |
| Permission | Android `SecurityException` reading a restore file whose URI grant has lapsed; any call to a runtime-permission API (the app should make none); a library touches a protected iOS API without a usage string and iOS terminates the app; installed permissions or Info.plist usage keys differ from the allowlist embedded at build time (A38 drift); Android kills the process after a permission change | File adapters; one wrapper that is the only allowed route to permission APIs; a startup drift check in the native module; ApplicationExitInfo `REASON_PERMISSION_CHANGE` | `PERM_URI_REVOKED`, `PERM_UNEXPECTED_REQUEST`, `PERM_DRIFT`, `PERM_KILLED` |
| Uncaught JS exceptions | A throw in a keypad handler, the wake-up timer (§6.5), the session effect runner, or an engine invariant (an NPC event after 300 s) | `ErrorUtils.setGlobalHandler`, chained to React Native's own handler with `isFatal` kept | `JS_UNCAUGHT` + site |
| Unhandled promise rejections | A screen effect awaits an SQLite query with no `catch`; an `expo-sharing`, haptics or audio promise rejects | Hermes promise-rejection tracking (exact hook to confirm in a spike) | `JS_UNHANDLED_REJECTION` |
| React render errors | A heat-map cell receives `NaN` from Q8; a theme lacks a variant token; a results screen gets a malformed row | A root error boundary plus an `ErrorBoundary` export on each expo-router route; `componentDidCatch` supplies the component stack | `RENDER_ERROR` + route |
| Native crashes, ANRs, hangs | A native crash in Reanimated, worklets or SQLite; a memory kill on a 2–3 GB Android; a blocked main thread (ANR); an iOS hang or launch watchdog; a CPU exception | On next launch: MetricKit (iOS), ApplicationExitInfo (Android 11+), a clean-exit marker (all versions); Organizer and Play vitals | `NATIVE_CRASH`, `ANR`, `IOS_HANG`, `LOW_MEMORY_KILL`, `UNCLEAN_EXIT` |
| Dev errors in production | `__DEV__` is true; the E2E flag or 10× time scale is on; a dev-client or dev-menu module is present; the Android build is debuggable; the iOS build carries `embedded.mobileprovision`, so it is not App Store–signed (verify); the embedded profile, bundle ID, git SHA or build number disagree with the native build (provenance mismatch); `expo-updates` is present (A17); an `invariant()` fails | A startup self-check, plus a production `invariant()` that records instead of throwing | `DEV_FLAG_IN_PROD`, `E2E_FLAG_IN_PROD`, `DEV_CLIENT_IN_PROD`, `DEBUGGABLE_IN_PROD`, `PROVENANCE_MISMATCH`, `ASSERTION_FAILED` |

Expected user-input failures, such as a restore file that fails validation or a cancelled share sheet, count as warnings with a reason code, so they never trip an alarm.

The CI checks the plan already has (the A38 allowlist, the E2E-flag assertion, the `expo-updates` check) catch most drift and dev-in-production problems before release. The runtime detectors are a backstop for a build that skipped CI or a check with a gap.

## Event schema and privacy rules

Every event is built from an allowlist: a field not in this table cannot be sent, and string fields accept only enums, hashes or version strings.

| Field | Example | Rule |
| --- | --- | --- |
| `schema` | `1` | Integer |
| `event_id` | random UUID v4 | New for every event; used only to drop duplicates, never kept as an install ID |
| `ts` | `2026-12-05T14:07Z` | UTC, truncated to the minute |
| `env` | `production` | `development`, `preview`, `e2e` or `production`, taken from `EAS_BUILD_PROFILE` at build time |
| `app_version`, `build_number` | `1.2.0`, `42` | From the native build |
| `git_sha`, `eas_build_id` | `3f9c2ab`, a UUID | Embedded at build time from EAS build environment variables (names to verify) |
| `channel` | none | Not used, because the plan has no `expo-updates` (A17). Add the channel and update ID only if OTA is ever adopted |
| `platform`, `os_version` | `ios`, `18.3` | Major and minor version only |
| `device_class` | `phone`, `mem_3_6gb` | Form factor plus a RAM bucket; no model name (Organizer and Play vitals already break crashes down by model) |
| `kind`, `code`, `severity` | `io`, `DB_WRITE_FULL`, `error` | Enums from the taxonomy |
| `fingerprint` | 16 hex characters | See below |
| `frames` | up to 20 `{fn, file, line, col}`, or Hermes bytecode offsets | Bundle-relative file names only; absolute paths removed |
| `route` | `/play/[cardId]` | Route template with parameters stripped |
| `context` | `{app_state, uptime_bucket, db_schema, free_disk_bucket}` | Enums and buckets only |
| `counts` | `{occurrences, launches, unclean_exits, dropped}` | Client-side counters since the last upload; they give rates without any identifier |

Never sent:

- Children's data: nicknames, profile IDs, card IDs, answers, scores, timings, settings or theme choices.
- Free text of any kind, including `Error.message`. Typed errors send only their `code`; untyped errors send the error class and frames.
- File paths, URIs and export or backup file names. An iOS container path contains a per-install UUID.
- Device identifiers: IDFA, IDFV, Android ID, AAID, serial numbers, device name, MAC address. The IP address is never logged server-side.
- Locale, time zone and precise play times.

Enforcement: a fast-check property test fills the database with marker nicknames (including bidi and emoji strings) and asserts that no serialized event or report ever contains one. The parent's "View details" screen shows the exact payload.

### Identifier policy

| Policy | What is sent | What it allows | Cost |
| --- | --- | --- | --- |
| None (recommended) | A random ID per event only | Error counts per build; errors per 1,000 launches and crash-free launch rate from client counters | Cannot count "installs affected" |
| Per-launch ID | A random ID per launch, not stored | Groups the events of one launch | Small; still no linking across launches |
| Rotating install ID (for example weekly) | A random ID regenerated every 7 days | Installs affected; per-install crash-free rate | A persistent identifier for the rotation window, so COPPA personal information; may add "Device ID" to the App Store label and "Device or other IDs" to Data safety |
| Persistent install ID or Cognito identity | A stable ID | Full per-install history | Not acceptable for this app |

### Fingerprinting and symbolication

- **Typed errors.** Fingerprint = hash of kind, code and site, where site is a constant the throwing code passes. It stays stable across builds.
- **Untyped JS errors.** The client hashes kind, error class and the top 5 frames as bytecode offsets, which is stable within one build. The backend re-fingerprints after symbolication on function name and source file, which is stable across builds.
- **Source maps.** Each EAS build keeps its composed Metro + Hermes source map, keyed by EAS build ID: in a private S3 bucket (O2, O4) or as a build artifact (O1). Extracting it from EAS without Sentry's plugin needs a short spike; Sentry's plugin does it automatically (O3).
- **Native.** Keep the iOS dSYMs of every build: Organizer symbolicates App Store crashes, and MetricKit call stacks need the dSYM. Upload R8 mapping files and native debug symbols to Play Console for Android vitals; ApplicationExitInfo tombstones need the same symbols.

## Shared client-side pipeline

All four options share one on-device pipeline (about 4.5 dev-days), and the options differ only in where its events go.

```mermaid
flowchart LR
  subgraph Capture
    G["ErrorUtils global handler"]
    H["Hermes rejection tracker"]
    B["Error boundaries<br/>root + per route"]
    T["Typed errors from DB,<br/>file and permission adapters"]
    N["Next-launch native reader<br/>MetricKit / ApplicationExitInfo<br/>clean-exit marker"]
    D["Startup self-check<br/>dev-in-prod, provenance, drift"]
  end
  G --> S["Scrub: build the event<br/>from the allowlist"]
  H --> S
  B --> S
  T --> S
  N --> S
  D --> S
  S --> R[("diagnostics.db<br/>capped ring buffer")]
  R --> P["Parent area: Diagnostics<br/>view, clear, send report"]
  R --> U["Uploader (O2, O4 only)<br/>batch, backoff, kill switch"]
```

1. **Capture.** The sources in the diagram. Every handler runs inside try/catch, so a telemetry failure never throws. The global handler records first, then calls the previous handler, so a fatal error still ends the app the way React Native intends.
2. **Scrub.** Builds the event from the schema allowlist. Anything that fails validation is dropped and a `dropped` counter goes up.
3. **Store.** A separate `diagnostics.db`, not `mathfacts.db`, so a corrupt or full main database can still be reported. It lives in the cache directory, is excluded from OS backups (consistent with A44), and is cleared by "Clear" and by Delete all.
   - Caps: 200 events or 256 KB. Events with the same fingerprint merge into one row with a count and first and last seen. Rows older than 30 days are removed.
   - If even this write fails (disk full), the event stays in memory for the session and `dropped` counts it.
4. **Upload (O2 and O4 only).** At most once every 6 hours, plus on the next launch after a fatal error. It runs after the first screen is idle and when the app goes to the background.
   - Up to 50 events per request, a 10 s timeout, exponential backoff with jitter from 1 minute to 24 hours, and `Retry-After` honoured.
   - Events are deleted only after a 2xx response; a batch the server rejects as invalid is dropped and counted.
5. **Kill switch and sampling.** Each upload response carries `{enabled, sample per kind, min_build, ttl_hours}`. The app caches it, so no extra request is needed, and the backend can also drop any build server-side. A build-time flag removes the uploader from builds where it is off.

### Parent Diagnostics setting

A new screen in the gated parent area, `/parent/diagnostics`:

- A status line, for example "3 problems recorded since 1 December".
- **View details:** each event in plain words, with its exact payload.
- **Send a report:** writes a JSON file to the cache directory and opens the share sheet; the file is deleted after sharing (A43 export hygiene).
- **Clear diagnostics.**
- O2 and O4 only: a **Send anonymous error reports automatically** switch, with one sentence on what is sent and a link to the privacy policy.

| Consent model | How it works | Coverage | Fit with the privacy promise |
| --- | --- | --- | --- |
| Opt-in, default off | The switch stays off until a parent turns it on | Low. Real opt-in rates are unknown, so plan for a minority | Strongest |
| Ask once (recommended) | The first time a parent enters the parent area, one screen asks "Send anonymous error reports?" with Yes and No of equal weight; skipping means No | Medium | Strong: an explicit, informed choice |
| On by default with notice | The switch starts on; the parent area and privacy policy say so | Highest | Weakest. COPPA's internal-operations exception does not require consent (counsel to confirm), but this contradicts "nothing leaves the device" |

Google lets an app declare collection as optional only if every user can opt in or out ([Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)). All three models meet that, as long as the switch is available to everyone.

## O1: Store-native and local diagnostics, no network

O1 adds no network path. The platforms' own crash pipelines cover crashes for users who share diagnostics, and everything else stays in an on-device log that a parent can send.

```mermaid
flowchart LR
  subgraph Device["Child's device: no INTERNET"]
    App["App pipeline<br/>capture, scrub"] --> Buf[("diagnostics.db")]
    Native["Local Expo module<br/>MetricKit / ApplicationExitInfo"] -->|next launch| Buf
    Buf --> Screen["Parent area: Diagnostics<br/>view, clear, send report"]
    OS["OS crash reporter"]
  end
  Screen -->|share sheet, parent's choice| Mail["Parent's mail app"]
  Mail -->|attachment| Inbox["Support inbox"]
  OS -->|users who share with developers| ASC["App Store Connect<br/>Xcode Organizer"]
  OS -->|users who agreed to share| Vitals["Play Console<br/>Android vitals"]
  Inbox --> Triage["Developer triage"]
  ASC --> Triage
  Vitals --> Triage
```

How it works:

- **Apple.** The Xcode Organizer shows crash reports from App Store customers who share diagnostics with developers; TestFlight users share crash reports automatically ([Apple](https://developer.apple.com/tutorials/data/documentation/xcode/acquiring-crash-reports-and-diagnostic-logs.md)).
- **Google.** Android vitals uses data only from users who agreed to share it. Its core vitals are the user-perceived crash rate and ANR rate, with overall bad-behaviour thresholds of 1.09% and 0.47% ([Android vitals](https://developer.android.com/topic/performance/vitals)).
- **Local Expo module** (Swift and Kotlin, created with `npx create-expo-module@latest --local`, [Expo](https://docs.expo.dev/modules/get-started/)). On iOS it reads MetricKit diagnostic payloads: crashes, hangs, CPU exceptions, disk-write exceptions and launch diagnostics ([MXDiagnosticPayload](https://developer.apple.com/documentation/metrickit/mxdiagnosticpayload.md)). On Android 11+ it reads `ApplicationExitInfo`: crash, native crash, ANR, low-memory and permission-change exits, with native tombstone traces from API 31 ([ApplicationExitInfo](https://developer.android.com/reference/android/app/ApplicationExitInfo)). It also checks the clean-exit marker, installed permissions and build provenance.
- Apple's developer support reported in May 2025 that MetricKit crash diagnostics still arrive with both sharing settings off, and advised treating them as potentially personal data ([forum](https://developer.apple.com/forums/thread/784399)). That is fine on the device; uploading them would be collection.
- **Parent-sent report.** The scrubbed event list, shown to the parent before sending, goes through the share sheet to the support address.

| Class | Recorded on device | Reaches the developer |
| --- | --- | --- |
| I/O | Yes | Only in a parent-sent report |
| Permission | Yes | Reports; drift is also caught by CI before release |
| Uncaught JS | Yes | Fatal ones appear as native crash reports from opted-in users, with the JS message but unsymbolicated JS frames; all of them in reports |
| Unhandled rejections | Yes | Reports only |
| Render errors | Yes | Reports only |
| Native crash, ANR, hang | iOS: MetricKit. Android 11+: ApplicationExitInfo. Older Android: clean-exit marker only | Organizer and Android vitals for opted-in users, plus reports |
| Dev errors in production | Yes | CI catches most before release; runtime hits only in reports |

| Area | Compliance impact |
| --- | --- |
| Apple 1.3 / 5.1.4 | None. No third-party analytics, and the app sends nothing. Apple collects Organizer data under each user's own setting |
| Google Play Families | None. No SDK and no identifiers transmitted |
| COPPA | None expected. The app transmits nothing. A report comes from the parent's own mail app and holds no child data; the developer receives the parent's email address, as with any support email. Counsel to confirm |
| App Privacy label | Stays "Data Not Collected". A report meets Apple's optional-disclosure test: infrequent, not primary functionality, optional, provided by the user with the sender visible, and chosen each time (interpretation; confirm) |
| Data safety | Stays "no data collected". The app transmits nothing itself; the parent shares a file through another app (interpretation; confirm) |
| Privacy manifest | No collected data types. If the app reads free disk space to classify disk-full errors, declare the disk-space required-reason API category (reason code to verify). Confirm at build time that the MetricKit and ApplicationExitInfo calls are not on Apple's required-reason list |

Plan decisions changed: none of S2, A17 or A38. Small additions:

- §11.5 and §13.8 native-module allowlist: add the one first-party diagnostics module.
- A43 export hygiene: the diagnostics report follows the same cache-and-delete rule.
- A44 backup rules: exclude `diagnostics.db`.
- §11.4 privacy policy: one sentence on the optional report a parent may send.
- T11 and T12 (logs and crash-report messages): the typed-error rule becomes enforced by the scrubber and its property test.

| New threat | Mitigation |
| --- | --- |
| A scrubber bug puts child data in a report | Allowlist schema, the marker-nickname property test, and the parent's preview before sending |
| A child sends a report | The screen sits behind the parental gate (A15, A39) |
| The native module crashes at launch | Reads run after the first render, inside try/catch, behind a feature flag |

**Effort, cost, operations.** 7 dev-days: shared pipeline 4.5, native module 2, symbol upload and a triage runbook 0.5. Running cost $0. Operations: a weekly look at Organizer, Android vitals and any reports received; no infrastructure.

**Pros**

- Keeps every approved decision and the "we collect nothing" promise.
- No new infrastructure, vendor or attack surface.
- MetricKit and ApplicationExitInfo record more than the store dashboards show.
- The whole pipeline is reused by O2 and O4.

**Cons**

- Developers see non-crash errors only when a parent sends a report.
- Store data covers only users who share diagnostics, and arrives with a delay.
- JS frames in store crash reports are not symbolicated.
- No real-time alarm when a dev error reaches production.

## O2: First-party AWS pipeline into CloudWatch

O2 sends anonymous, allowlisted events to the developer's own AWS account, where CloudWatch stores them, turns them into metrics and raises alarms. It gives the fastest first-party signal, but it reopens the plan's no-network decisions.

```mermaid
flowchart LR
  subgraph Device
    App["App pipeline<br/>capture, scrub, buffer"]
  end
  subgraph AWS["Developer's AWS account"]
    Edge["Front door<br/>HTTP API + throttling, or<br/>CloudFront + WAF"] --> L["Lambda validator<br/>schema, size, enums<br/>IP never stored"]
    L --> CWL[("CloudWatch Logs<br/>one group per env<br/>30 or 90 days")]
    L --> DDB[("DynamoDB<br/>first-seen fingerprints")]
    CWL -->|EMF| M["CloudWatch metrics"]
    M --> Al["Alarms"] --> SNS["SNS email"]
    L -.->|optional| FH["Firehose to S3<br/>Athena"]
    Maps[("S3: source maps<br/>per EAS build")]
  end
  App -->|HTTPS batch, no IDs| Edge
  L -->|kill switch, sampling| App
  Maps --> Sym["Symbolicate script"]
  CWL --> Sym
```

Components:

- **Front door.** AWS WAF cannot attach to API Gateway HTTP APIs: its regional list names REST APIs only ([WAF resources](https://docs.aws.amazon.com/waf/latest/developerguide/how-aws-waf-works-resources.html)). The choices are an HTTP API with route throttling and no WAF (cheapest), CloudFront with WAF in front of the HTTP API, or a REST API with WAF.
- **Lambda validator.** Strict JSON schema, a body of 64 KB at most, enums only, a timestamp window and de-duplication by `event_id`. It never reads or writes the source IP. It writes one structured log line per event, plus an Embedded Metric Format (EMF) line that CloudWatch turns into metrics ([EMF](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Embedded_Metric_Format.html)).
- **Logs and metrics.** One log group per environment with 30- or 90-day retention. EMF metrics by `env` and `kind` only; build and fingerprint stay log fields queried with Logs Insights, which keeps the metric count low.
- **First-seen table.** DynamoDB, keyed by fingerprint, records the first build that sent it. A new fingerprint in a production build emits a `NewFingerprint` metric that alarms.
- **Optional archive.** Lambda to Data Firehose to S3, queried with Athena for long-term trends.

Variants:

- **OTLP.** The app sends OTLP/JSON log records and Lambda forwards them to CloudWatch's OTLP logs endpoint with SigV4 ([OTLP endpoints](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch-OTLPEndpoint.html)). Heavier payloads, but a vendor-neutral format if the backend moves later.
- **CloudWatch Logs HTTP ingestion straight from the app with a bearer token: not recommended.** AWS positions bearer tokens for cases where SigV4 is not feasible, such as third-party log forwarders ([HTTP ingestion](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CWL_HTTP_Endpoints.html)); a token shipped in the app would let anyone write to the log group.
- **CloudWatch RUM for mobile: not recommended.** Launched in November 2025 for native iOS and Android through the ADOT SDKs over OTLP ([announcement](https://aws.amazon.com/about-aws/whats-new/2025/11/real-user-monitoring-mobile-apps-cloudwatch)), with an optional public resource policy for unauthenticated sending ([setup](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch-RUM-web-mobile.html)). I found no React Native SDK (absence unverified). It records sessions, screen loads and network spans, which drifts toward product analytics.

| Client authentication (no AWS credentials in the app) | Strength | Privacy cost | Verdict |
| --- | --- | --- | --- |
| None, plus throttling or WAF and strict validation | Low but bounded | None | Baseline |
| An API key header per environment | Identifies the app; allows per-key throttling and rotation; not a secret | None | Add |
| An HMAC-signed payload with a per-build key | Raises the bar; the key can be extracted from the app | None | Optional |
| App Attest or Play Integrity | Strong | A per-install key or device signals; Play Integrity depends on Google Play services | Not for this app |
| Cognito unauthenticated identities | Short-lived AWS credentials | Each guest gets a unique identifier ([Cognito](https://docs.aws.amazon.com/cognito/latest/developerguide/identity-pools.html)): a persistent identifier under COPPA | Not for this app |

Coverage: every taxonomy class reaches the developer within minutes of the next upload, from devices where telemetry is on. Native crashes, ANRs and hangs need the native module from O1 (2 more days); without it, only the clean-exit marker reports them.

| Area | Compliance impact |
| --- | --- |
| Apple 1.3 / 5.1.4 | Data goes to the developer's own AWS account, so on a plain reading this is first-party, not "third-party analytics" (interpretation: Apple does not define the term). Stay within the limited-case bar anyway: no device or network data that could identify a device |
| App Privacy label | "Data Not Collected" ends. Declare Diagnostics: Crash Data and Other Diagnostic Data (plus Performance Data if hangs are sent), not linked, purpose App Functionality. Apple treats personal information under privacy laws as linked; with no stored IP and no identifier, "not linked" is defensible, but confirm |
| Privacy manifest | Add `NSPrivacyCollectedDataTypes` entries for the same types: linked false, tracking false, purpose App Functionality; no tracking domains |
| Google Play Families | No SDK, so the approved-SDK rule is not engaged. No AAID, Android ID or other listed identifiers are sent |
| Data safety | Declare Crash logs and Diagnostics: collected, not shared, encrypted in transit, optional if every user has the switch |
| COPPA | The server receives IP addresses, which are personal information. The internal-operations exception allows collecting a persistent identifier and no other personal information, solely to maintain or analyse the app's functioning or protect its security, without parental consent. The privacy notice must name those operations and how the identifier is kept from other uses ([16 CFR 312](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312)). The amended rule's written retention policy and security programme then probably apply ([Finnegan](https://www.finnegan.com/en/insights/articles/coppas-amended-rule-is-now-in-full-effect-what-operators-need-to-know.html)). Counsel to confirm |

| Plan decision | Change under O2 |
| --- | --- |
| S2 (settled: no network, no crash SDKs) | Reopened for diagnostics only; still no crash SDK |
| §1.1 "Private by construction" | Rewritten |
| A17 (Android release blocks `INTERNET`) | `INTERNET` allowed in production; `AD_ID` still blocked |
| A38 (allowlist with `INTERNET` only in development) | The allowlist adds `INTERNET` to the profiles that upload; CI asserts it |
| §6.12, §11.5 lint ban on `fetch` | One sanctioned module, `src/telemetry/transport.ts`, with a lint exception and code-owner review |
| §11.1 COPPA; §11.4 policy items 3, 6, 7 and 8 | Rewritten for the internal-operations exception, a retention period and AWS as service provider |
| §11.2 label and manifest; §11.3 Data safety | As in the compliance table |
| §13.2 boundary "App to network: must stay empty"; T23, T30 | The boundary becomes "one host". Android loses its OS-level backstop against a compromised dependency sending data out |
| A44 release gate; §13.8 zero-network run | Becomes "only the telemetry host" in App Privacy Report and proxy runs |
| §14.3 flow 7; P6 exit criterion "production Android build requests no `INTERNET`" | The airplane-mode flow stays; the permission criterion changes |

| New threat | Mitigation |
| --- | --- |
| Flooding the endpoint to run up cost | Throttling or a WAF rate rule; Lambda reserved concurrency; an AWS budget alarm |
| Spoofed or poisoned events (fake errors, alarm fatigue) | Schema and enum validation; only known build IDs accepted; fingerprint alarms require frames that resolve in that build's source map |
| An attacker injects personal data into logs | No free-text fields; unknown keys and long strings rejected |
| Replayed requests | `event_id` de-duplication and a timestamp window |
| A compromised dependency exfiltrates data now that `INTERNET` exists | Dependency and native-module allowlists, Socket and lint; App Privacy Report and proxy runs must show only the telemetry host |
| AWS account takeover exposes logs | MFA, least-privilege roles, no personal data in logs, short retention |

Running cost, US East list prices as of December 2026. Assumptions: 5 events per install per month, 2 events per request, about 1 KB per event; at 50k installs that is 250k events, 125k requests and 0.25 GB of logs.

| Item | Unit price | 50k installs | 1k installs |
| --- | --- | --- | --- |
| API Gateway HTTP API | $1.00 per million requests (REST API: $3.50) | $0.13 | under $0.01 |
| Lambda | $0.20 per million requests + $0.0000166667 per GB-second; 1M requests and 400k GB-s free | $0 | $0 |
| CloudWatch Logs ingestion | $0.50 per GB; 5 GB free | $0 | $0 |
| EMF custom metrics | $0.30 per metric-month; 10 free | about $3 for 20 metrics | about $3 |
| Alarms | $0.10 per alarm-month; 10 free | $0–1 | $0–1 |
| DynamoDB, SNS email | On-demand and free tier | under $1 (unverified) | under $1 |
| **Subtotal without WAF** |  | **about $3–5** | **about $1–4** |
| AWS WAF (optional) | $5 per web ACL + $1 per rule + $0.60 per million requests | about $8 | about $8 |
| **Total with WAF** |  | **about $11–13** | **about $9–12** |

Prices from the [CloudWatch](https://aws.amazon.com/cloudwatch/pricing/), [API Gateway](https://aws.amazon.com/api-gateway/pricing/), [Lambda](https://aws.amazon.com/lambda/pricing/) and [WAF](https://aws.amazon.com/waf/pricing/) pricing pages. The API Gateway free tier lasts 12 months for new customers, and WAF prices change on 2027-02-01. Keeping metrics to 10 or fewer brings the no-WAF cost close to $1.

**Effort, cost, operations.** 12 dev-days: shared pipeline 4.5, transport 1.5, AWS stack as code 3, symbolication 1.5, compliance and CI updates 1.5. Add 2 for the native module. Operations: medium. An AWS account and its infrastructure code to maintain, alarm triage by email, retention settings, a quarterly access review and a yearly privacy-notice review.

**Pros**

- Real-time signal from production.
- No third-party SDK, and full control of schema, retention and deletion.
- Uses CloudWatch, as the client suggested, for a few dollars a month.

**Cons**

- Reopens S2, A17, A38 and the store disclosures.
- Android loses its OS-level network backstop.
- A public endpoint to defend.
- Symbolication, grouping and release views must be built.
- Coverage depends on the consent model.

## O3: Hosted crash-reporting SDK (Sentry), with a self-hosted variant

O3 gives the richest tooling for the least build effort, but it puts a third-party SDK in a child-directed app, the riskiest combination under all three rule sets.

```mermaid
flowchart LR
  subgraph Device
    App["App + Sentry React Native SDK<br/>beforeSend allowlist"]
  end
  EAS["EAS Build<br/>Sentry config plugin"] -->|source maps, debug IDs| SaaS
  App -->|HTTPS envelopes| SaaS["Sentry SaaS"]
  App -.->|self-hosted variant| SH["Self-hosted Sentry on EC2<br/>4 CPU, 16 GB RAM"]
  SaaS --> Alerts["Issue and release-health alerts"]
  SH --> Alerts
  Alerts --> Dev["Developer"]
```

How it works:

- **Setup.** `@sentry/react-native` with its Expo config plugin and `getSentryExpoConfig` in Metro. Source maps for native builds upload automatically during EAS builds, with the auth token stored as an EAS environment variable ([Sentry](https://docs.sentry.io/platforms/react-native/guides/expo/sourcemaps/uploading/expo/)).
- **Capture.** Uncaught JS errors, unhandled rejections through Hermes's native rejection tracking ([Sentry](https://docs.sentry.io/platforms/react-native/integrations/unhandled-rejections)), native crashes and, with configuration, ANRs and app hangs. Release health and "new issue in this release" alerts come built in.
- **Privacy settings.** `sendDefaultPii` stays off (the default); the IP is set to none on the client and server-side IP storage is turned off; console breadcrumbs, screenshots, view hierarchy and Session Replay are off; `beforeSend` re-applies the schema allowlist. Sentry still infers the IP from each request ([data collected](https://docs.sentry.io/platforms/react-native/guides/expo/data-management/data-collected/)) and uses IDs "randomly generated per device, per app, and per installation" ([mobile privacy](https://docs.sentry.io/security-legal-pii/security/mobile-privacy/)).
- **Self-hosted variant.** Sentry is Fair Source under the Functional Source License. The minimum is 4 CPU cores, 16 GB RAM plus 16 GB swap and 20 GB of disk; every service, Kafka included, runs single-node, with no scaling guidance or dedicated support ([self-hosted](https://develop.sentry.dev/self-hosted/)).

| Other SDK | Identifier behaviour | Kids and Families fit |
| --- | --- | --- |
| Firebase Crashlytics | Generates a Crashlytics installation UUID, rotated with the Firebase installation ID ([Firebase](https://firebase.google.com/docs/android/play-data-disclosure)); its terms require users' affirmative consent before personal information is collected ([terms](https://firebase.google.com/terms/crashlytics)) | Poor |
| BugSnag | Persists user information between launches by default on iOS; tracks sessions automatically ([BugSnag](https://docs.bugsnag.com/platforms/react-native/react-native/configuration-options)) | Poor without heavy configuration |
| Expo Observe (`expo-observe`, SDK 58) | A random client ID per install, a session ID, the IP, coarse location inferred from the IP, and app interactions; data deleted after 90 days ([Expo](https://docs.expo.dev/eas/observe/reference/store-privacy-declarations/)) | Poor for production; built for performance analytics |

None of Sentry, Crashlytics or BugSnag appears on Google's Families self-certified list, which covers ads SDKs only.

Coverage: every taxonomy class, in every build that contains the SDK.

| Area | Compliance impact |
| --- | --- |
| Apple 1.3 / 5.1.4 | Sentry is third-party analytics in the plain sense. It is allowed only in "limited cases" where the service collects no device or network information that could identify a device; server-side IP inference and installation IDs are hard to square with that. Developers report Kids rejections for third-party analytics SDKs ([forum](https://developer.apple.com/forums/thread/131840); anecdotal, unverified) |
| Google Play Families | Child-only apps must not contain SDKs "not approved for use in primarily child-directed services". Google publishes no approval list for crash SDKs, so the status is uncertain |
| COPPA | Sentry would receive IP addresses and installation IDs from children's devices as the developer's service provider. Sentry's terms forbid "Sensitive Personal Information", defined to include information protected by COPPA, and any personal data without a DPA ([terms](https://sentry.io/legal/terms/)) |
| App Privacy label and manifest | Crash Data, Performance Data and Other Diagnostic Data, not linked, App Functionality (Sentry's guidance). Sentry's required-reason APIs (UserDefaults CA92.1, system boot time 35F9.1, file timestamp C617.1) must go in the app's own manifest, because React Native links Sentry statically ([Sentry](https://docs.sentry.io/platforms/react-native/guides/expo/data-management/apple-privacy-manifest/)) |
| Data safety | Crash logs and Diagnostics, and probably Device or other IDs for the installation ID |

Plan decisions changed: everything in O2's table, plus S2's "no third-party crash SDKs", §11.3 "only SDKs suitable for child-directed services", the §11.5 and §13.8 SDK scans (which fail on "sentry" today), T34, and the threat assessment's SDK denylist.

| New threat | Mitigation |
| --- | --- |
| The DSN is public, so anyone can send fake events | Sentry's rate limits and inbound filters; alerts on rates, not single events |
| A large native and JS SDK joins the supply chain | Exact pins, the 7-day release-age cooldown (A36), Socket review of each update |
| A vendor holds error data from children's devices | Self-hosting, or keeping the SDK out of builds children use |
| Self-hosted: an internet-facing server to patch | Managed TLS, automatic OS patching, Sentry upgrade cadence, backups |

**Effort, cost, operations.** Hosted: 6 dev-days (setup and source maps 1, `beforeSend` allowlist and tests 1, detectors 1, parent screen 1, compliance and CI 1.5, privacy spike 0.5). $0 on the Developer plan (1 user, 5k errors a month) or $26–29 a month on Team (50k errors) ([pricing](https://sentry.io/pricing/)). Self-hosted: 3 more days, and about $130–180 a month for a 4 vCPU, 16 GB instance with storage and backups (estimate, unverified). Operations: low hosted; high self-hosted (upgrades, Kafka and ClickHouse, backups, security patches).

**Pros**

- Best tooling: symbolication, grouping, release health and alerts work on day one.
- Least build effort of the network options.
- Captures native crashes, ANRs and hangs without a custom native module.

**Cons**

- A third-party SDK in a Kids Category and Families app, with no published approval path.
- Sentry's terms exclude COPPA-protected data.
- Sends installation IDs; the IP reaches the vendor.
- Reopens everything O2 does, plus the SDK rules.
- Self-hosting moves the risk to an ops burden.

## O4: Hybrid by environment

O4 runs O2's pipeline at full detail in the builds testers and consented playtest families use, keeps production offline at first (Step 1), and later sends a minimal stream from production only for parents who agree (Step 2).

```mermaid
flowchart TB
  subgraph Builds
    D["development<br/>everything, 100%"]
    P["preview, e2e, TestFlight, Play internal<br/>everything, 100%, same privacy rules"]
    R1["production, Step 1<br/>no upload"]
    R2["production, Step 2<br/>fatal + error only, sampled,<br/>parent opted in"]
  end
  subgraph AWS["O2 backend: one stack, one log group per env"]
    GDev[("dev")]
    GPre[("preview")]
    GProd[("prod")]
  end
  D --> GDev
  P --> GPre
  R2 --> GProd
  R1 --> O1["O1: Organizer, Android vitals,<br/>parent-sent report"]
  R2 --> O1
  GPre --> Gate["Release gate:<br/>no new error fingerprints"]
  GProd --> Alarm["Alarms: dev-in-prod,<br/>new fingerprint, crash-free launches"]
```

| Environment | Who runs it | What is sent | Network |
| --- | --- | --- | --- |
| development | Developer devices with Metro | Everything at 100%, warnings included. Hosted Sentry is optional here only | Already allowed (A38) |
| preview, e2e, TestFlight, Play internal | Testers, the client and playtest families (§14.4) | Everything at 100%, under the same privacy rules as production; the playtest consent form says so | `INTERNET` added to these profiles |
| production, Step 1 | Everyone | Nothing uploaded; O1 only | No `INTERNET`; A17 and A38 unchanged |
| production, Step 2 | Parents who opt in | Fatal and error kinds only, sampled by the kill switch; no warnings | `INTERNET` in the manifest of every install |

Android grants `INTERNET` at install time. In Step 2 the permission is therefore on every production install, even where no parent opts in: the switch controls behaviour, not the backstop. That is the core trade-off of Step 2.

Sentry stays out of preview builds because children play TestFlight and Play internal builds in the §14.4 playtests. Those count as builds children use and follow the production rule: no third-party SDK.

**Release gate.** A release candidate is promoted only after its preview and TestFlight builds show no new fingerprint of severity error or fatal for an agreed testing window, for example 3 days.

Coverage: in Step 1, every class from non-production builds within minutes, and production as in O1. In Step 2, production fatal and error classes from opted-in devices within minutes.

| Area | Step 1 | Step 2 |
| --- | --- | --- |
| Apple 1.3 / 5.1.4, label, manifest | Production unchanged. Whether TestFlight-only telemetry needs any App Store disclosure is unverified | As O2 |
| Google Play Families, Data safety | Production unchanged; confirm how internal-testing builds are treated | As O2, declared optional |
| COPPA | Playtest devices send IP addresses; cover it in the written parental consent §14.4 already requires | As O2 |

| Plan decision | Step 1 | Step 2 |
| --- | --- | --- |
| A38 | `INTERNET` also in preview and e2e. T23 wanted those profiles to match production; the production release candidate is still tested offline, and the uploader is compiled out of production | `INTERNET` in production too |
| §14.4 playtest consent | One added line | Unchanged |
| Native-module allowlist, A43, A44 | As O1 | As O1 |
| S2, A17, §11, §13.2, T23, T30, A44 zero-network run | Unchanged for production | As O2 |

New threats: Step 1 adds O2's endpoint threats on a low-volume, non-production endpoint (API key and throttling suffice). Step 2 adds O2's full list.

**Effort, cost, operations.** Step 1: 14.5 dev-days (O1 7, transport 1.5, AWS stack 3, symbolication 1.5, per-profile config and CI assertions 1, consent and allowlist updates 0.5). Step 2: 1 more day (privacy policy, label, manifest, Data safety, production flag). Running cost: about $0–2 a month in Step 1 at tester volume, with no WAF; Step 2 as O2, on lower volume because of opt-in. Operations: as O2.

**Pros**

- Answers "did a dev error reach this environment?" in real time for every pre-release build, and gates releases on it.
- Production keeps every approved decision until the client and counsel choose Step 2.
- No third-party SDK in any build children use.
- Step 2 is a small, separate decision on top of work already done.

**Cons**

- The most build effort.
- Preview builds differ from production by one permission and the uploader.
- Step 2 carries O2's cons, including the lost Android backstop on every install.

## Comparison and recommendation

O4 is the only option that gives real-time error signal before every release while leaving production's approved decisions intact. O1 is the minimum, and O3 is not recommended for any build children use.

| Criterion | O1 | O2 | O3 | O4 (Step 1 / Step 2) |
| --- | --- | --- | --- | --- |
| Time to learn of a production crash | Days (store dashboards) | Minutes after the next launch | Minutes | Days / minutes |
| Non-crash production errors visible | Only in parent-sent reports | Yes | Yes | Reports / yes, opted-in devices |
| Pre-release (preview, TestFlight) errors visible | TestFlight crashes only | Yes | Yes | Yes / yes |
| Third-party SDK in builds children use | No | No | Yes | No |
| Identifier sent | None | None (IP reaches AWS, not stored) | Installation ID; IP reaches Sentry | None |
| App Privacy label | Data Not Collected | Diagnostics, not linked | Diagnostics, maybe IDs | Unchanged / Diagnostics |
| Android production build without `INTERNET` | Kept | Lost | Lost | Kept / lost |
| Approved decisions reopened | None | S2, A17, A38, §11, §13 | O2's, plus SDK rules | A38 for preview only / O2's |
| Effort (dev-days) | 7 | 12 (14 with native module) | 6 hosted, 9 self-hosted | 14.5 / +1 |
| Running cost per month | $0 | About $1–5; $9–13 with WAF | $0–29; about $130–180 self-hosted | About $0–2 / as O2 |
| Operations burden | Low | Medium | Low hosted, high self-hosted | Medium |
| Symbolication and grouping | Stores for native; JS by hand | Built in-house | Built in | Built in-house |

### How each option answers "did a dev error sneak into production?"

| Option | Before release | In production |
| --- | --- | --- |
| O1 | The plan's CI provenance, E2E-flag and allowlist checks; TestFlight crash reports | Organizer crashes per build; Android vitals crash and ANR rates per release against the 1.09% and 0.47% thresholds; detector hits only in parent reports |
| O2 | The same CI checks; alarms in any build that uploads | An alarm on any `dev_in_prod` event (threshold 1); an alarm on a fingerprint first seen in a production build; crash-free launch rate per build from client counters |
| O3 | Sentry issues per release in preview builds | Release health (crash-free sessions per release); "new issue in release" and regression alerts |
| O4 | O2's alarms on preview and TestFlight builds, plus the release gate | Step 1 as O1; Step 2 as O2 for opted-in devices |

### Recommendation

Adopt **O4 in two steps**. If the 14.5 days of Step 1 do not fit the budget, ship O1 alone (7 days) for v1 and add the rest later; nothing in O1 is thrown away.

1. **It answers the client's question directly.** Every pre-release environment raises real-time alarms on new errors and dev-in-production detectors, and the release gate stops a regressed build before it ships. Production keeps O1's store data and parent reports.
2. **No approved decision changes for production in Step 1.** S2, A17, the production half of A38, the labels and the COPPA position all stand until the client and counsel choose Step 2.
3. **Little is wasted.** The shared pipeline (4.5 days) and the native module (2 days) serve every option, and Step 2 is a one-day switch on finished work.
4. **Step 2 is the smallest network change available.** First-party, allowlisted events with no identifier mean no third-party SDK, no approved-SDK question, and only IP addresses to cover under COPPA's internal-operations exception.
5. **O3 stays out of builds children use.** Sentry's terms exclude COPPA-protected data, Families publishes no approval path for crash SDKs, and Apple's Kids rules discourage third-party analytics. Hosted Sentry in `development` builds only is an optional convenience.
6. **CloudWatch fits the client's suggestion** at a few dollars a month. WAF can wait until Step 2, or until throttling proves insufficient.

## Decisions the client needs to make

- [ ] **Production network.** Keep production offline for v1 (O1, or O4 Step 1), or approve network diagnostics from production (O2, or O4 Step 2), reopening S2, A17 and A38?
- [ ] **Consent model for production uploads.** Opt-in with default off, ask once (recommended), or on by default with notice?
- [ ] **Identifier policy.** None (recommended), a per-launch ID, or a rotating install ID?
- [ ] **Third-party SDKs.** None anywhere (recommended), or hosted Sentry in `development` builds only?
- [ ] **AWS setup.** Account owner, region (US East or an EU region), log retention (30 or 90 days), and who receives alarms.
- [ ] **WAF.** From day one (about $8 a month more) or throttling only until abuse appears?
- [ ] **Budget and timing.** Add 7 days (O1) or 14.5 days (O4 Step 1) to the 44-day plan, and in which phases?
- [ ] **Counsel review before Step 2.** The COPPA notice and retention policy, the App Privacy label and the Data safety answers.

## Sources

Pages opened between 2026-12-05 and 2026-12-06. Several were served as stored copies dated late 2026.

**Apple**

- [App Review Guidelines 1.3 and 5.1.4](https://developer.apple.com/app-store/review/guidelines/)
- [App privacy details on the App Store](https://developer.apple.com/support/app-privacy-on-the-app-store)
- [NSPrivacyCollectedDataTypes](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacycollecteddatatypes.md)
- [MXDiagnosticPayload](https://developer.apple.com/documentation/metrickit/mxdiagnosticpayload.md)
- [Acquiring crash reports and diagnostic logs](https://developer.apple.com/tutorials/data/documentation/xcode/acquiring-crash-reports-and-diagnostic-logs.md)
- [Developer forums: MetricKit with sharing off (Apple DTS, May 2025)](https://developer.apple.com/forums/thread/784399)
- [Developer forums: third-party analytics in the Kids Category](https://developer.apple.com/forums/thread/131840)

**Google**

- [Play Families policy](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en)
- [Families Self-Certified Ads SDK Program](https://support.google.com/googleplay/android-developer/answer/9900633/)
- [Families self-certified SDK list](https://support.google.com/googleplay/android-developer/answer/12955712?hl=en-AU)
- [Data safety section](https://support.google.com/googleplay/android-developer/answer/10787469)
- [Android vitals](https://developer.android.com/topic/performance/vitals)
- [ApplicationExitInfo](https://developer.android.com/reference/android/app/ApplicationExitInfo)

**COPPA**

- [16 CFR Part 312 (eCFR, current to 2026-08-13)](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312)
- [Federal Register final rule, 2025-04-22](https://www.govinfo.gov/content/pkg/FR-2025-04-22/html/2025-05904.htm) (opened in part; the §312.5(c)(7) discussion was not reached)
- [Finnegan: amended rule in full effect (2026-05-15)](https://www.finnegan.com/en/insights/articles/coppas-amended-rule-is-now-in-full-effect-what-operators-need-to-know.html)
- [Loeb & Loeb: the amended COPPA rule](https://www.loeb.com/zh-hans/insights/publications/2025/05/childrens-online-privacy-in-2025-the-amended-coppa-rule)

**AWS**

- [CloudWatch Logs HTTP ingestion endpoints](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CWL_HTTP_Endpoints.html), [OTLP logs](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CWL_HTTP_Endpoints_OTLP.html), [OTLP endpoints](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch-OTLPEndpoint.html), [Embedded Metric Format](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Embedded_Metric_Format.html)
- [CloudWatch RUM for iOS and Android (announcement, 2025-11-19)](https://aws.amazon.com/about-aws/whats-new/2025/11/real-user-monitoring-mobile-apps-cloudwatch), [mobile setup](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch-RUM-web-mobile.html), [blog (2025-12-09)](https://aws.amazon.com/blogs/mt/amazon-cloudwatch-rum-supports-mobile-application-monitoring)
- [Resources AWS WAF can protect](https://docs.aws.amazon.com/waf/latest/developerguide/how-aws-waf-works-resources.html)
- [Cognito identity pools](https://docs.aws.amazon.com/cognito/latest/developerguide/identity-pools.html)
- Pricing: [CloudWatch](https://aws.amazon.com/cloudwatch/pricing/), [API Gateway](https://aws.amazon.com/api-gateway/pricing/), [Lambda](https://aws.amazon.com/lambda/pricing/), [WAF](https://aws.amazon.com/waf/pricing/)

**SDKs and frameworks**

- Sentry: [Expo source maps](https://docs.sentry.io/platforms/react-native/guides/expo/sourcemaps/uploading/expo/), [data collected](https://docs.sentry.io/platforms/react-native/guides/expo/data-management/data-collected/), [mobile privacy](https://docs.sentry.io/security-legal-pii/security/mobile-privacy/), [Apple privacy manifest](https://docs.sentry.io/platforms/react-native/guides/expo/data-management/apple-privacy-manifest/), [unhandled rejections](https://docs.sentry.io/platforms/react-native/integrations/unhandled-rejections), [terms](https://sentry.io/legal/terms/), [pricing](https://sentry.io/pricing/), [self-hosted](https://develop.sentry.dev/self-hosted/)
- Firebase: [Crashlytics terms](https://firebase.google.com/terms/crashlytics), [Play data disclosure](https://firebase.google.com/docs/android/play-data-disclosure)
- [BugSnag React Native configuration](https://docs.bugsnag.com/platforms/react-native/react-native/configuration-options)
- Expo: [Observe store privacy declarations](https://docs.expo.dev/eas/observe/reference/store-privacy-declarations/), [expo-observe in SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/observe/), [monitoring services](https://docs.expo.dev/monitoring/services), [Expo Modules: get started](https://docs.expo.dev/modules/get-started/), [Expo Router error handling](https://docs.expo.dev/router/error-handling/)
- [React: error boundaries](https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary)

**Unverified items**

- Whether Apple and Google treat a first-party AWS pipeline as outside "third-party analytics" (an interpretation, not a stated rule).
- Whether a parent-sent report keeps "Data Not Collected" and "no data collected" (interpretation of the optional-disclosure and sharing rules).
- The Hermes promise-rejection hook and React Native's release-build behaviour; to confirm in a spike.
- EAS environment variable names for git SHA and build ID, and extracting Hermes source maps from EAS without Sentry's plugin.
- That App Store and TestFlight builds never contain `embedded.mobileprovision`.
- The disk-space required-reason code, and that MetricKit and ApplicationExitInfo need no required-reason entry.
- Whether TestFlight-only or Play internal-testing telemetry needs any store disclosure.
- That no React Native SDK exists for CloudWatch RUM (absence of evidence).
- Cost estimates for self-hosted Sentry, DynamoDB and SNS.
- Real opt-in rates for the consent models.
- A Sentry forum thread titled "Sentry SDK not allowed in Google Play Families program" could not be opened (it redirects to a login page).
