# Triage runbook (PLAN §6.13, A45, A46)

How the developer finds out that a release is crashing or carries a dev error, with no network telemetry. The app sends nothing. The sources are the store consoles (users who share diagnostics) and the report a parent chooses to send. Cost: $0, no infrastructure.

Status: written in i4-05 before the first store build. Parts marked **unverified** have not been exercised on a real release yet; confirm each on the first production build and then delete the word.

## 1. Keep symbols for every release build

JS frames in store crash reports are not symbolicated, and native frames need the symbol files of the exact build. Keep these for every build that is submitted or distributed, keyed by the EAS build ID (and the version and build number):

| What | Platform | Where it comes from | Where it goes | Used by |
| --- | --- | --- | --- | --- |
| dSYM bundle (`*.dSYM.zip`) | iOS | Archive from the production build | Kept as a build artifact in a private folder named `<version>-<build>-<easBuildId>/`. Upload to App Store Connect happens with the archive; Organizer symbolicates App Store and TestFlight crashes from it. Keep a copy: MetricKit stacks need the dSYM too | Organizer crashes, parent-sent iOS reports (counts only, no stacks leave the module) |
| R8 mapping file (`mapping.txt`) | Android | `android/app/build/outputs/mapping/release/mapping.txt` of the production build | Play Console, App bundle explorer, Downloads tab, "Upload ProGuard mapping file", for that version code. Also keep a copy | Android vitals stack traces |
| Native debug symbols (`native-debug-symbols.zip`) | Android | `android/app/build/outputs/native-debug-symbols/release/` | Play Console, same place, "Upload native debug symbols" | Native crashes and ANRs in Android vitals |
| Hermes source map (`index.android.bundle.map`, `main.jsbundle.map`) | both | The composed Metro + Hermes map of the production build | Kept with the build, named with the EAS build ID | Reading JS frames from a Play Console or Organizer crash by hand |

**How to get the files out of EAS (unverified, spike on the first production build).** Add the paths above to `buildArtifactPaths` in the `production` profile of `eas.json` (EAS uploads them as build artifacts, even if the build fails), then download them with the build from the Expo dashboard and file them as above. Proposed `eas.json` change (needs `human-reviewed`, not made in i4-05 because the paths have to be confirmed against a real build):

```json
"production": {
  "buildArtifactPaths": [
    "android/app/build/outputs/mapping/release/mapping.txt",
    "android/app/build/outputs/native-debug-symbols/release/*.zip",
    "android/app/build/generated/sourcemaps/react/release/*.map",
    "ios/build/*.dSYM.zip",
    "ios/build/**/*.map"
  ]
}
```

Do not turn on `uploadSourceMaps` or `uploadDebugSymbols`: they send the files to Expo's servers for Expo Observe, which the project has not adopted (A45 keeps the telemetry decision at option O1). Ask the developer first.

Retention: keep symbols for as long as that version can still be installed from a store, and at least 12 months. Losing a dSYM makes that build's iOS crashes unreadable for good.

## 2. Before a release goes out (the "did a dev error sneak in" gate)

1. Run the checks in `docs/RELEASE-VERIFICATION.md` on the release-candidate artifacts. Every row must be pass, or a human-accepted exception.
2. After the build is on TestFlight and in Play internal testing, read the TestFlight crash reports and Play pre-launch report for that build.
3. Install the build once, open Parent, Diagnostics, View details. A production build must show no `DEV_FLAG_IN_PROD`, `E2E_FLAG_IN_PROD`, `DEV_CLIENT_IN_PROD`, `DEBUGGABLE_IN_PROD`, `PROVENANCE_MISMATCH` or `EXPO_UPDATES_IN_PROD` event. Any of them means stop.

## 3. After release: the weekly look

There is no real-time alarm. Once a week (and the day after each release), 15 minutes:

1. **Xcode Organizer, Crashes** (Window, Organizer, Crashes): filter by the newest version and build. Note crash count and any new top crash. Open the report; it symbolicates with the dSYM from section 1. Check the **Hangs** and **Disk Writes** tabs too (MetricKit categories).
2. **Play Console, Quality, Android vitals**: open Crashes and ANRs, filter by the newest version code, device type and Android version.
   - Core vitals thresholds (overall, per user): **user-perceived crash rate 1.09%** and **user-perceived ANR rate 0.47%**. A rate at or above either is "bad behaviour" and hurts store visibility.
   - Also look at the per-phone-model view in Play Console; it has its own thresholds, which the plan does not state (read the current values there).
3. Compare with the previous release: a new top cluster or a rate that doubled is a regression.
4. Write one line in `docs/PROGRESS.md` risks log only if something needs a fix.

Both consoles only include users who agreed to share diagnostics and arrive with a delay, so a quiet console is weak evidence. Say so in any "all clear" note.

## 4. Triage steps for a crash cluster

1. Find the build: version, build number and EAS build ID (Organizer shows the build; Play shows the version code). Fetch that build's symbols and source map from section 1.
2. Native crash: read the symbolicated native stack in the console. JS crash (shows as a native crash at the Hermes or React Native frame): symbolicate the JS frames by hand with the build's source map (`npx metro-symbolicate`-style tools are not installed; use the map with any source-map reader on the developer's machine).
3. Reproduce on the Simulator or emulator with a development build of the same commit (`git` SHA of the EAS build; the build's `easBuildId` links to the commit in the Expo dashboard, because the in-app git SHA marker is empty, see `docs/RELEASE-VERIFICATION.md` exceptions).
4. Fix on a branch with a test; release a new build; confirm the cluster's rate falls in the next weekly look.

## 5. Reading a parent-sent diagnostics report

A parent sends the report from Parent, Diagnostics, Send a report; it arrives as `mathfacts-diagnostics-YYYY-MM-DD.json` through their mail app. It contains only the scrubbed schema (`src/diagnostics/schema.ts`): no names, answers, scores, identifiers, locale or time zone. If one ever contains anything else, that is a scrubber bug: stop, tell the developer, delete the message.

Top level:

| Field | Meaning |
| --- | --- |
| `schemaVersion` | Report format version (1) |
| `generatedAt` | UTC minute the report was built |
| `build` | `environment` (`production` or `development`), `appVersion`, `buildNumber`, `gitSha` (empty in this repository), `easBuildId` |
| `device` | `platform`, `osVersion` (major.minor), `deviceClass.formFactor` and `ramBucket` |
| `counters.dropped` | Events lost because a write failed or memory was full (a non-zero value means the log is incomplete) |
| `counters.scrubbed` | Fields the scrubber refused to store |
| `events[]` | One row per fingerprint |

Each event:

| Field | Meaning |
| --- | --- |
| `kind` | `io`, `permission`, `js`, `render`, `native`, `dev` or `input` (expected user-input failure, a warning) |
| `code` | The typed code from `src/errors/codes.ts` (for example `DB_WRITE_FULL`, `RENDER_ERROR`, `ANR`) |
| `severity` | `warning`, `error` or `fatal` |
| `fingerprint` | 16 hex characters; the same fingerprint is the same problem. Typed errors hash kind, code and site; JS errors hash kind, error class and the top 5 frames |
| `count`, `firstSeen`, `lastSeen` | How many times and when (UTC minute) |
| `route` | Route template with parameters stripped, for `RENDER_ERROR` |
| `frames` | Up to 20 `file.bundle:line:col` entries for JS errors (bytecode offsets: symbolicate with that build's source map, section 1) |
| `context` | Fixed-vocabulary keys only: `site`, `source`, `errorClass`, `fatal`, `reason`, `mismatch`, `permission` |

How to triage a report:

1. Check `build.environment`. `development` in a report from a store build is itself a finding (`DEV_FLAG_IN_PROD`).
2. Read `build.easBuildId` and fetch that build's source map and symbols.
3. Sort events by `severity` then `count`. `dev` kind events first: they mean the release gate failed.
4. `native` events (`NATIVE_CRASH`, `JAVA_CRASH`, `ANR`, `IOS_HANG`, `LOW_MEMORY_KILL`, `UNCLEAN_EXIT`) carry counts and a `reason`, never stacks; get the stack from the store console for that build.
5. `PERM_DRIFT` with a `permission` context names a permission or plist key outside the A38 allowlist: stop and run the artifact checks on that build.
6. `io` events with `DB_*`: ask the parent for nothing more (no data is requested); check whether low storage fits (`DB_WRITE_FULL`), otherwise reproduce with the same OS and RAM bucket.
7. Reply to the parent without asking for child data. Delete the report mail once triaged (the report is not kept).
