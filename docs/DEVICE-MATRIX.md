# Device matrix (PLAN §14.3, §15 P7)

Status 2026-12-13: the plan's six physical devices are not available (the developer has none for
this release). Only a simulator and two emulators exist. The rows below say so; nothing is claimed
that was not run.

Check columns: **Smoke** = `docs/SMOKE-TEST.md`; **Flow 1** = `e2e/flows/01-first-run.yaml`;
**Reader** = VoiceOver or TalkBack spot check (`docs/A11Y-CHECKLIST.md`); **Cold start** under
2.5 s (low-end Android only); **Key** press visual response under 50 ms; **Map** fact map open
under 300 ms; **Frames** no dropped frames in the timer animation; **Shadow** Android 7–8 shadow
fallback (low-end Android only).

## Physical devices (plan)

| Device | Smoke | Flow 1 | Reader | Cold start < 2.5 s | Key < 50 ms | Map < 300 ms | Frames | Shadow |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| iPhone SE (3rd gen) | not available (no devices) | not available (no devices) | not available (no devices) | n/a | not available (no devices) | not available (no devices) | not available (no devices) | n/a |
| Current 6.1" iPhone | not available (no devices) | not available (no devices) | not available (no devices) | n/a | not available (no devices) | not available (no devices) | not available (no devices) | n/a |
| iPad (10th gen) | not available (no devices) | not available (no devices) | not available (no devices) | n/a | not available (no devices) | not available (no devices) | not available (no devices) | n/a |
| Low-end Android, 2–3 GB RAM, Android 8–10 | not available (no devices) | not available (no devices) | not available (no devices) | not available (no devices) | not available (no devices) | not available (no devices) | not available (no devices) | not available (no devices) |
| Mid-range Android, Android 15–16 | not available (no devices) | not available (no devices) | not available (no devices) | n/a | not available (no devices) | not available (no devices) | not available (no devices) | n/a |
| Android tablet | not available (no devices) | not available (no devices) | not available (no devices) | n/a | not available (no devices) | not available (no devices) | not available (no devices) | n/a |

The P7 exit criterion "all Maestro flows green on the simulator, the emulator and one physical
device each" cannot be met on the physical-device part; this is a logged exception for the
developer to approve.

## Simulator and emulators (available)

| Target | Smoke | Flow 1 | Reader | Cold start | Key | Map | Frames | Shadow |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| iOS Simulator "iPhone 18 Pro" | pending: e2e run | pending: e2e run | not available (VoiceOver needs a device) | n/a | pending: e2e run | pending: e2e run | pending: e2e run | n/a |
| Android emulator "Pixel10" | pending: e2e run | pending: e2e run | pending: e2e run | indicative only | pending: e2e run | pending: e2e run | pending: e2e run | n/a |
| Android emulator "Medium_Phone_API_37.0" | pending: e2e run | pending: e2e run | pending: e2e run | indicative only | pending: e2e run | pending: e2e run | pending: e2e run | n/a |

The main session runs Maestro on these from the `e2e` builds and fills in the cells. The `e2e`
build runs the clock 10 times faster (`e2e/README.md`), so frame and key-press timings from it
describe the harness, not release play.

Emulator and Simulator timings are indicative only. They run on desktop CPUs, share the host's
memory and GPU, and have none of the low-end Android's constraints, so they cannot stand in for the
cold start, key-press, fact-map or dropped-frame budgets, and no emulator covers the Android 7–8
shadow fallback (the emulators are far newer).

## What CI covers instead

CI smoke budgets, not device numbers: `src/engine/adaptive/selector.bench.test.ts` (10,000 picks
under 2 s) and `src/engine/adaptive/snapshot.bench.test.ts` (adaptive snapshot build and fact-map
model build under generous limits). The Sprint timer's stepped updates and the idle screens are
component-tested (`docs/POWER-RESULTS.md`).
