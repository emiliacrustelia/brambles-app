---
name: inc1-06-device-hardening
description: Increment 1, day 6. Hardens the play loop on real devices - backgrounding, calls and other interruptions, lock screen, app kill, timer drift, pause cap - with a device checklist, fixes and regression tests; the child plays (playtest round 1).
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# 06 · Device hardening (Increment 1, day 6)

## Goal

The game behaves correctly on real phones under real interruptions, and the timer display never drifts from the engine. The child plays for the first time and the findings are logged.

## Read first (only these ranges; `docs/PLAN-INDEX.md` has line numbers)

- PLAN §2.5 (triggers, pause cap, app killed, screen sleep), §6.9 Timer and Display timers, §6.11 (AppState and timers), §16.1 row "Timer errors under backgrounding, calls or UI jank".
- PLAN §14.4 (playtest round 1: who, questions, ethics) and §15 P2 acceptance ("timer display within 100 ms of the engine over a 10-min Sprint").
- `docs/SMOKE-TEST.md`.

## Inputs and dependencies

- Step 05 done; the newest build on at least one iPhone and one Android phone (a `preview` build if possible, so airplane mode works).

## Do

1. Write `docs/DEVICE-TESTS.md`: a checklist with expected results for each case below, per platform, with build, device, OS and result columns.
   - Home button / app switcher / lock screen mid-problem → Paused, problem voided; Resume → 3-2-1 → new problem.
   - Incoming call (iOS `inactive`), Control Centre, notification shade, Siri/assistant → Paused.
   - Rotation attempt (portrait only), font scale 200% on parent screens, play numerals capped at 1.3×.
   - Paused longer than 10 minutes (wall clock; device asleep in between) → "won't be scored", game abandoned.
   - App killed during countdown, answering and feedback → next launch: no crash, game `abandoned` (`killed`), attempts kept.
   - 10-minute Sprint (or a test build with a debug time readout): display within 100 ms of the engine at start, middle and end; the bar steps 4–10 times a second; m:ss changes exactly at second boundaries.
   - Low-end Android: key press visual response under 50 ms; no dropped timer frames visible.
   - Keep-awake: the screen does not sleep in play; it can sleep on results and pause.
   - Android Back during play → Paused; swipe-back on iOS disabled in play.
2. Run the checklist with the human on devices (they operate the phones; you record results and investigate failures with logs from the development build).
3. Fix each failure on a branch `fix/06-<topic>` with a regression test (fake clock or component test) before the fix. Timer, pause and session changes need the `human-reviewed` label.
4. Playtest round 1 (§14.4) with the child, run by the parent: written parental consent, no face or voice recordings, anonymised notes, the child may stop any time. Questions: do they find ✓ and Skip? Is −1 upsetting? Does the timer cause stress? Can they read every problem? Log findings with severity in `docs/PLAYTEST-1.md`.

## Contracts to honour

All contracts unchanged unless the integration-owner approves a change (for example a `GameView` field for a debug readout).

## Tests to write

A regression test for every fixed device bug; a long-run fake-clock test (10-minute Sprint) asserting display values against engine values at every step; a double-PAUSE and pause-during-feedback test if not already present.

## Acceptance criteria

- Every checklist row passes on one iPhone and one Android phone, or has a logged fix or a dated deferral approved by the human.
- `npm run ci` green; CI green on the fix PRs.
- `docs/PLAYTEST-1.md` exists with findings and proposed actions.

## Do not

- "Fix" drift by adding intervals or by trusting timer lateness; fix it from timestamps.
- Record children's faces, voices or names in any file.

## Human checkpoint

Smoke test; the child plays; the parent reviews `docs/PLAYTEST-1.md`. Human review of every timer/pause fix.

## Report back and update progress

Checklist summary per platform, fixes (PRs and SHAs), playtest headlines, deferrals. Update PROGRESS.md step 06 and the smoke-test log. Next: `/inc1-07-release-v0.1`.

Notes from the user: $ARGUMENTS
