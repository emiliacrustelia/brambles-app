# Device matrix (PLAN §14.3, §15 P7)

Status 2026-12-14: the plan's six physical devices are not available. The Maestro flows have run
on the iOS Simulator and one Android emulator (below). One Android phone (Pixel 11 Pro, Android 17)
has been available over USB since 2026-12-13 and has the e2e build installed, but nothing in this
matrix has been run on it yet. The rows below say so; nothing is claimed that was not run.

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
| iOS Simulator "iPhone 18 Pro", iOS 27.2 | not run | pass (2026-12-14, build `98b1ac45`) | not available (VoiceOver needs a device) | n/a | not measured | not measured | not measured | n/a |
| Android emulator "Pixel10" | not run | not run | not run | not measured | not measured | not measured | not measured | n/a |
| Android emulator "Medium_Phone_API_37.0" | not run | pass (2026-12-13, build `6c089fa3`) | not run | not measured | not measured | not measured | not measured | n/a |

Maestro results (all flows in `e2e/flows/`, real-time `e2e` builds, Maestro 2.13.0):

| Target | Build | Passed | Not run |
| --- | --- | --- | --- |
| iOS Simulator "iPhone 18 Pro" | `98b1ac45` from `main` @ a11918d (2026-12-14) | 01, 02, 03, 04, 05, 06, 08, 09 | 07 (Android only), 06b (no fixture) |
| Android emulator "Medium_Phone_API_37.0" | `6c089fa3`, same app code as `main` @ a11918d (2026-12-13) | 01, 02, 03, 04, 05, 06, 07, 08, 09 | 06b (no fixture) |

The simulator and emulator part of the P7 criterion is met. Two runs failed for reasons outside the
app and passed on a clean rerun: iOS flow 04 (the XCTest driver failed at launch, then the Mac
slept), and Android flows 02, 03 and 06 while the host was heavily loaded (a second emulator and
other runs at the same time made the game's timers fire up to about 4 times late). Flow 2 then ran
three times on each of two builds, 170–171 s every time. Run one platform at a time with one
emulator.

The flows check behaviour, not timings, so the Key, Map and Frames cells stay "not measured". The
`e2e` build runs in real time (C8 v7) but is still a test build with fixed seeds and gate numbers.

Emulator and Simulator timings are indicative only. They run on desktop CPUs, share the host's
memory and GPU, and have none of the low-end Android's constraints, so they cannot stand in for the
cold start, key-press, fact-map or dropped-frame budgets, and no emulator covers the Android 7–8
shadow fallback (the emulators are far newer).

## What CI covers instead

CI smoke budgets, not device numbers: `src/engine/adaptive/selector.bench.test.ts` (10,000 picks
under 2 s) and `src/engine/adaptive/snapshot.bench.test.ts` (adaptive snapshot build and fact-map
model build under generous limits). The Sprint timer's stepped updates and the idle screens are
component-tested (`docs/POWER-RESULTS.md`).
