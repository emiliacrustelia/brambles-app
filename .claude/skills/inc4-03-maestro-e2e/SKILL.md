---
name: inc4-03-maestro-e2e
description: Increment 4, stream 3. The seven Maestro end-to-end flows on an e2e EAS profile with a 10x time scale and fixed seeds (asserted absent from production), deep-link and gate-lockout flows, run on simulator, emulator and one physical device each.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i4-03 · Maestro end-to-end flows (Increment 4)

Run as **release-engineer** with **ui-dev** for testIDs, on branch `stream/i4-03-e2e` (own worktrees; `npm ci`), or a session `claude --worktree i4-03-e2e`.

## Goal

Seven automated flows prove the core journeys on both platforms, including offline, and the E2E switches can never reach a store build.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §14.3 "End to end (Maestro)" (seven flows) and the deep-link and gate bullets; §6.6 Deep links; §11.5 last two items; §6.2 Maestro version (2.13.0); `docs/threat-assessment.md` Maestro row (pinned release plus checksum).

## Inputs and dependencies

- v0.3 merged; i4-01 for flow 6 (restore and undo) — write flow 6 last or against i4-01's branch.

## Files to create

- `e2e` EAS profile with `EXPO_PUBLIC_E2E=1`, which enables a 10× time scale in the clock adapter and fixed seeds; a CI check (and a startup detector from i3-04) that production builds lack it.
- `e2e/flows/`: 1 first run (gate, create profile, save Sprint card, play, results, progress, fact map); 2 Countdown unanswered (20 timeouts, "ran out" rows); 3 Versus hard (scoreboard moves while idle; loss or tie); 4 background/foreground mid-game and the pause cap with the accelerated clock; 5 theme switch with screenshots in all four themes; 6 data (step-up before export, restore and reset; export JSON, reset, Undo, restore); 7 the whole of flow 1 in airplane mode on a production-like Android build without `INTERNET`. Plus deep links to each parent route from a cold and a warm start landing on the profile picker, and a gate lockout that survives killing the app.
- Stable `testID`s where flows need them (no visible text changes).
- CI: a nightly or manual e2e job if a runner is available; otherwise a documented local run script `e2e/run.sh` with the pinned Maestro version and checksum.

## Contracts to honour

C8 clock adapter (time scale lives there, never in the engine). No production behaviour changes.

## Tests to write

The flows themselves, plus a unit test that the time scale and fixed seeds are off unless `EXPO_PUBLIC_E2E=1`, and a build-config test that the production profile cannot set it.

## Acceptance criteria

- All flows green on the iOS simulator, the Android emulator and one physical device each (PLAN §15 P7); airplane-mode flow green; production build check passes.

## Do not

- Ship any E2E flag or time scale in production; download Maestro without the pinned version and checksum.

## Report back and update progress

Branch and SHA, flows, run results per platform, flakiness notes. Update PROGRESS.md i4-03 (or include the row text in your report).

Notes from the user: $ARGUMENTS
