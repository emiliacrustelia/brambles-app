---
name: inc4-04-device-matrix-power-playtest
description: Increment 4, after streams 1-3 merge. Device-matrix and performance pass, the scripted 60-minute power drain test against the plan's targets, the idle check, and playtest round 2 with children and parents - with findings fixed or deferred.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i4-04 · Device matrix, power drain test, playtest round 2 (Increment 4)

Run in the main session with the humans operating devices. Fixes go on branches `fix/i4-04-<topic>`.

## Goal

Evidence that v1.0 works across the target devices, meets the battery targets, and is liked and understood by children and parents.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §14.3 Device matrix and Performance budgets; §12.5 (tools, drain test procedure, targets); §12.4 "two things to confirm"; §14.3 Power and battery bullet; §14.4 Round 2; §15 P7 row; `docs/power-analysis.md` §7.

## Inputs and dependencies

- i4-01…03 merged; a `preview` release build (not a development build, §12.5) with the drain-test variant flags available only in preview/e2e.

## Do

1. `docs/DEVICE-MATRIX.md`: iPhone SE (3rd gen), a current 6.1" iPhone, iPad (10th gen), a low-end Android (2–3 GB RAM, Android 8–10), a mid-range Android (15–16), an Android tablet. For each: smoke test, Maestro flow 1 if possible, VoiceOver/TalkBack spot check, cold start (< 2.5 s on low-end Android), key-press response (< 50 ms), fact map open (< 300 ms), no dropped timer frames, Android 7–8 shadow fallback.
2. Drain test (§12.5): scripts for an hour of repeated 5-minute Sprints (`adb shell input` taps on Android; XCUITest or Maestro on iOS), airplane mode, fixed brightness (50% and 100%), 3 runs plus a home-screen baseline, one variable per run (theme, stepped vs continuous timer, 60 vs 120 Hz, haptics); `docs/POWER-RESULTS.md` against the targets (≤ ~1.5% per 5-minute game on a recent phone at 50%; ≤ 2.0% on an older LCD; ≤ 3.0% worst case; Lantern Hour ≥ 10% lower on OLED; idle screens near baseline). A miss sends the work to the stepped timer and refresh-rate policy first (§12.5).
3. Idle check: results, heat-map and paused screens run no animation or interval for 2 minutes (component test plus an Instruments/Profiler look).
4. Playtest round 2 (§14.4): 5–8 children aged 6–10 plus parents, release candidate, written consent, no recordings, anonymised notes; questions from §14.4 (theme preference, calm vs agitated, easy Versus beatable, parent setup under 2 minutes, naming 3 facts to practise from the fact map, Gentle difficulty). Findings in `docs/PLAYTEST-2.md`.
5. Fix or defer every finding (with the human), regression tests for fixes; timer and native changes need `human-reviewed`.

## Contracts to honour

All, unchanged unless the integration-owner approves.

## Tests to write

Regression tests for each fix; the idle-screen component test if missing.

## Acceptance criteria

- No open P1 or P2 bugs; round 2 findings fixed or deferred with a reason; drain-test targets met, or each miss logged with a fix or a client-approved exception (PLAN §15 P7).

## Do not

- Measure power on development builds; record children's faces, voices or names.

## Report back and update progress

Matrix summary, power table vs targets, playtest headlines, fixes and deferrals. Update PROGRESS.md i4-04.

Notes from the user: $ARGUMENTS
