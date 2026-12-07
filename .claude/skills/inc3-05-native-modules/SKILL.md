---
name: inc3-05-native-modules
description: Increment 3, stream 5 (after the diagnostics schema merges). Two small local Expo modules - diagnostics (MetricKit on iOS, ApplicationExitInfo on Android 11+, clean-exit marker, permission drift, build provenance) and frame-rate (Android 60 Hz request during play) - with fixture parsing tests, allowlist updates, a new dev build and human review.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i3-05 · Native modules: diagnostics and frame rate (Increment 3)

Run in the main session (native Swift and Kotlin need the human's eyes), with the **release-engineer** for config, allowlists and builds. Branch `native/i3-05`.

## Goal

The diagnostics log also captures native crashes, ANRs, hangs and memory kills on the next launch, and play requests 60 Hz on Android 11+ and releases it on pause and results; both modules are first-party, offline and on the native-module allowlist.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §6.13 "Native module", "Store consoles", "Open items"; §6.9 "Refresh rate (A32)"; §12.4 item 2; §14.3 "Native module, next-launch parsing" and "Refresh rate (A32)" bullets; §11.5 native-module allowlist; §15 P5 diagnostics row.
- Expo Modules API docs (docs.expo.dev): `npx create-expo-module@latest --local`.

## Inputs and dependencies

- i3-04's event schema and scrubber merged.

## Files to create

- `modules/diagnostics/` (created with `npx create-expo-module@latest --local`, asks): iOS reads MetricKit diagnostic payloads (crashes, hangs, CPU and disk-write exceptions, launch diagnostics); Android 11+ reads `ApplicationExitInfo` (crash, native crash, ANR, low memory, permission-change exits; tombstone traces from API 31); all platforms: clean-exit marker, installed permissions against the allowlist embedded at build time (A38), build provenance (bundle ID, git SHA, build number, EAS build ID). Reads run after the first render, inside try/catch, behind a feature flag; results go through the i3-04 scrubber.
- `modules/frame-rate/`: Android 11+ `Window.setFrameRate()` or `preferredDisplayModeId` request when the countdown starts, release on pause and results; no-op on iOS; never set `CADisableMinimumFrameDuration` (A32).
- Wire the C8 `FrameRate` adapter in the play layout (replace the no-op from day 4).
- Update `scripts/allowlists/native-modules.json`, `app.config.ts` plugins if needed, and the privacy manifest if a required-reason API is used (for example disk space; §6.13).
- New development build (asks) and install on both phones.

## Contracts to honour

C8 adapters (`FrameRate`, diagnostics reader), C9 codes. Permission allowlist unchanged.

## Tests to write

- Fixture MetricKit payloads (crash, hang, CPU exception, disk-write exception) and fixture `ApplicationExitInfo` records (crash, native crash, ANR, low memory, permission change) parse into scrubbed events with the right class and code; malformed or empty payloads are ignored without a crash (JS-side parser tests).
- Play layout requests 60 Hz at countdown and releases on pause and results (mocked module).
- `npm run check:permissions` and `npm run check:deps` pass; the built Info.plist lacks `CADisableMinimumFrameDuration`.

## Acceptance criteria

- `npm run ci` green; human review done (`human-reviewed` label).
- On a physical iPhone and Android phone: a forced native crash and a forced ANR each appear in the Diagnostics log after the next launch (Android 10 and older record only the clean-exit marker); an Android 11+ device reports a 60 Hz request during play.

## Do not

- Upload anything, add identifiers, or read MetricKit/ExitInfo before the first render.

## Report back and update progress

Branch and SHA, module files, tests, device results, allowlist and manifest changes, build ID. Update PROGRESS.md i3-05.

Notes from the user: $ARGUMENTS
