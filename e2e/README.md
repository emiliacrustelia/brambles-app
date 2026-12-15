# e2e

Maestro flows (PLAN §14.3), from Increment 4. Maestro CLI 2.13.0, pinned. Every flow passes on the
iOS Simulator (build `98b1ac45`, 2026-12-14) and the Android emulator (build `6c089fa3`,
2026-12-13), except 06b, which needs a fixture; results and known flakiness are in
`docs/DEVICE-MATRIX.md`. Run one platform at a time with a single emulator: a busy host makes the
game's timers fire late and the timed flows fail.

## The `e2e` build

`eas build --profile e2e` (needs the developer's approval) builds a release-mode app with
`EXPO_PUBLIC_E2E=1`: an iOS Simulator `.app` and an Android `.apk`. In that build only:

- Time is not scaled: the clocks run in real time, as in every other build (C8 v7). A Sprint lasts
  its real length (3 minutes for a 3 minute Sprint), and the pause-cap flow waits 10 min 10 s in the
  background to pass the 10 minute cap.
- Game seeds are fixed (`E2E_SEED`, `src/features/setup/saveAndStart.ts`) and the gate numbers are
  fixed: **4821** for the gate, **482160** for the step-up (`src/features/gate/challenge.ts`).

Everything else is a normal production build: no `INTERNET` permission (`npm run check:permissions
-- --profile e2e`), deep links rewritten to `/`. Guards that the flag can never ship:
`npm run check:e2e-flag` (only the `e2e` profile in `eas.json` sets it; only allowlisted files read
it; never the engine), and the startup self-check records `E2E_FLAG_IN_PROD` in a preview or
production build that has it.

## Running locally

```
e2e/run.sh ios     [flow files...]     # Simulator booted, e2e .app installed
e2e/run.sh android [flow files...]     # emulator running, e2e .apk installed
```

`run.sh` never downloads anything. It needs, from env vars with these defaults:

| Variable | Default |
| --- | --- |
| `MAESTRO_HOME` | `$HOME/tools/e2e/maestro-2.13.0/maestro` (contains `bin/maestro`) |
| `E2E_JAVA_HOME` | `$HOME/tools/e2e/jdk/jdk-17.0.21.1+2/Contents/Home` |
| `MAESTRO_ZIP` | `$HOME/tools/e2e/downloads/maestro-2.13.0.zip` (checksummed when present) |
| `E2E_DEVICE` | optional simulator UDID or adb serial |

Before running it checks the zip's SHA-256 and that `maestro --version` prints exactly `2.13.0`, and
refuses to run on a mismatch. If a tool is missing it prints the sources and exits non-zero:

- Maestro 2.13.0: `https://github.com/mobile-dev-inc/maestro/releases/download/cli-2.13.0/maestro.zip`,
  SHA-256 `ccc536679ed35e3a84b7e9e5c364f2371204c291fb331fec8c00e3e496dda5ff`.
- Eclipse Temurin 17.0.21.1+2 (aarch64 macOS): see the URL and SHA-256
  `2a88ccb044a8fb00957be93245da6357c11b55717511509d147cbcc5d93b2109` in `run.sh`.

It always sets `MAESTRO_CLI_NO_ANALYTICS=1` and `MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true`
(Maestro's CLI otherwise sends usage analytics; the project allows no telemetry). `run.test.mjs`
checks this, the version pin and the checksum behaviour with stub tools. Output and screenshots go to
`e2e/artifacts/` (ignored by git).

## Flows (`flows/`)

| File | Covers |
| --- | --- |
| `01-first-run` | gate, create profile, save a Sprint card, play (answers read from the problem label), results, fact map, progress |
| `02-countdown-unanswered` | 20 timeouts, "20 ran out" |
| `03-versus-hard` | NPC score moves while the child is idle; loss or tie |
| `04-background-pause-cap` | home and back pauses; 10 min 10 s away passes the pause cap |
| `05-themes` | all four themes, picker and play screenshots |
| `06-data` | step-up before export, export JSON, Reset, Undo |
| `06b-restore` | restore preview and confirm; needs `e2e/fixtures/mathfacts-backup.json` (skipped when absent; run.sh pushes it to Android Downloads) |
| `07-airplane-first-run` | flow 1 with airplane mode on; Android only (tag `android-only`) |
| `08-deep-links` | every parent route and the gate, cold and warm, lands on the profile picker |
| `09-gate-lockout` | three wrong entries lock the gate; the lockout survives killing the app |

`subflows/` and `scripts/` hold the shared steps and the small JavaScript helpers Maestro runs.

## testIDs

Existing ones are used where there were any (`keypad`, `key-0`..`key-9`, `key-submit`,
`problem-line`, `skip-button`, `pause-button`, `pause-overlay`, `score-npc`, `versus-row`,
`challenge-words`, `gate-cooldown`, `results-*`, `fact-map-summary`, `lifetime-totals`,
`history-empty`, `notice`, `theme-<id>`, `export-done`...). Added by i4-03: `welcome-setup`,
`welcome-title`, `picker-title`, `picker-grownups`, `profile-tile-<id>`, `parent-title`,
`parent-add-first`, `parent-add-child`, `parent-new-game-<id>`, `parent-edit-<id>`,
`parent-settings`, `parent-data`, `parent-diagnostics`, `parent-lock`, `data-title`,
`data-export-json`, `profile-save`, `segment-<value>` (setup choices and other segmented controls),
`setup-start`, `setup-save`, `child-title`, `child-play-again`, `child-card-<id>`, `child-progress`,
`child-fact-maps`, `child-themes`, `child-switch`, `child-grownups`, `results-title`,
`results-play-again`, `results-fact-map`, `results-done`, `pause-resume`, `pause-end`,
`pause-end-confirm`, `pause-keep-playing`, `pause-cap-ok`.

i4-01 must provide on `/parent/data` (flows 6 and 6b are written against these names):
`data-reset`, `reset-child-<profileId>`, `hold-confirm` (the 3 s hold; flows use `longPressOn`),
`data-undo`, `data-undo-done`, `data-restore`, `restore-preview`, `restore-confirm`,
`restore-error`.
