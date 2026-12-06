---
name: inc1-04-npc-play-loop
description: Increment 1, day 4. The NPC (normal CDF and inverse, truncated log-normal calibration, sampler) with the Monte Carlo acceptance test, plus the session store, effect runner, platform adapters and the engine-driven play screen, ending with Sprint playable on a phone.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# 04 · NPC, session store, effects, play screen (Increment 1, day 4)

## Goal

Sprint runs end to end on a real phone: card → 3-2-1 → answering with the custom keypad → calm feedback → stepped timer → pause on background → finish, with every attempt stored and the game completed in one transaction. The Versus opponent's model is implemented and calibrated to the plan's reference values.

## Read first (only these ranges; `docs/PLAN-INDEX.md` has line numbers)

- PLAN §5.1–§5.5 (NPC parameters, process, calibration, scheduling, Monte Carlo test), §1.2 S18, A10–A12.
- PLAN §2.5 (pause and interruptions), §6.5 (session store and wake-up timer code), §6.6 "Play" and "Results" bullets, §6.9 (timer and display timers, refresh rate note), §6.10 Haptics, §6.11 (AppState, keep-awake, startup sweep), §8.2 Play and Paused overlay, §10.1 screen-reader announcements.
- Contracts C1–C3, C5, C6, C8. Day 2–3 code in `src/engine`, `src/db`, `src/ui`, `app/play/[gameId].tsx` (static preview).

## Inputs and dependencies

- 03z done: streams merged, `main` green, development build on at least one phone (iPhone devices registered or TestFlight internal ready).

## Parallel inside this step

Start the NPC work as an **engine-dev** subagent (it runs in its own worktree, on branch `stream/04-npc`) and, at the same time, build the session store and play screen in this session. Merge the NPC branch through the integration-owner before wiring Versus (Versus end to end is day 5).

## Files to create

- NPC (engine-dev): `src/engine/npc/normal.ts` (Φ with Cody's rational erfc approximations, Φ⁻¹ with Acklam's algorithm plus one Halley step; tests to 1e-12 against reference values), `lognormal.ts` (σ = ln(max/avg)/2.5, bisection for μ until |m(μ) − avg| < 1e-9·avg or 100 iterations, cached constants, inverse-CDF sampling with clamping), `npc.ts` (`npcParams` for easy/medium/hard/custom with min = avg/4 and max as specified; implements the C3 `NpcModel` with exactly three uniforms per problem). Replace the scripted NPC in the reducer's Versus tests with the real model where useful.
- `src/platform/clock.ts` (monotonic `performance.now()`), `wallClock.ts`, `appState.ts`, `haptics.ts` (`expo-haptics`: correct and time-up only, lightest impact, never keys or wrong answers, gated by the profile's `haptics_on`, A34), `keepAwake.ts` (countdown and play only), implementing C8.
- `src/state/sessionStore.ts` and `src/state/effects.ts` per §6.5 and C6: `begin` creates the game row (`games.start` with a 32-bit seed from `expo-crypto`), resolves and locks the theme for the game (A35) and passes `wrongAnswerHoldMs`; `send` runs `step` and executes effects: `persistAttempt` → write queue (adds `game_id`, `profile_id`, `created_at`), `finishGame` → `games.complete` then `router.replace` to results, `abandonGame` → `games.abandon`, `feedback` → haptics, `scheduleWake` → the single wake-up timeout. Fact-stats snapshot is empty in Increment 1 (the bag ignores it).
- `app/play/_layout.tsx` (full-screen stack, gestures off, keep-awake) and `app/play/[gameId].tsx` driven by `useSession` selectors and `view(state, now)`: countdown, answering, feedback, paused overlay; Android Back sends `PAUSE`; swipe-back disabled; the AppState listener from §6.11 (leaving `active` pauses, nothing auto-resumes); display timeouts for the m:ss readout and timer steps from `src/engine/game/display.ts` (no intervals); screen-reader announcements (problem in words, feedback). The A32 60 Hz request module is Increment 3; leave a no-op adapter call where the play layout will request and release it.
- Startup: `app/_layout.tsx` already sweeps `in_progress` games; confirm.
- Results route stub `app/child/[profileId]/results/[gameId].tsx` showing points only (full screen on day 5).

## Contracts to honour

C1 (`createGame`, `step`, `view`), C3 `NpcModel`, C5 repositories and write queue, C6 `SessionStore`, C8 adapters. Change requests go to the integration owner.

## Tests to write

- NPC (§5.5): Φ/Φ⁻¹ reference values to 1e-12; preset μ equal to §5.3 to ±1e-4 (easy/medium 1.2494, hard 0.6328); custom μ − ln A constant (−0.1537); the Monte Carlo acceptance table with fixed seeds (presets N = 200,000; custom grid of 60 configs N = 50,000; 2,000 simulated 5-minute games within ±3% of 119 / 194 / 443); whole suite under 10 s. Add a nightly random-seed run to the nightly workflow (asks before editing `.github/`).
- Session store: a scripted Sprint through `send` produces the right effects in order; attempts reach the write queue as they happen; completion writes `score = SUM(points)`; abandon on END and on pause cap.
- Play screen (component): pause on AppState change; Android Back → PAUSE; one wake-up timer and at most one display timeout alive during play (`jest.getTimerCount() ≤ 2`); haptics called only for correct and time-up and never when `haptics_on` is off; keep-awake activated in countdown/play and released on pause and results.

## Acceptance criteria

- `npm run ci` green; CI green on the PRs (NPC branch and play-loop branch).
- On a phone: a 3-minute Sprint plays from a saved card to the results stub; backgrounding mid-problem shows Paused and Resume runs 3-2-1 with a new problem; the database holds every attempt and `game.score` equals their sum.
- `src/engine` coverage still ≥ 95%.

## Do not

- Use `setInterval` or animate `width`; trust timer lateness instead of timestamps.
- Show NPC problems, colour-only leads, or red timers.
- Add dependencies (all needed packages were installed on day 1).

## Human checkpoint

10-minute smoke test (`docs/SMOKE-TEST.md`, core block) on a phone; log it in PROGRESS.md. Human review of `src/state/`, `src/platform/` and play-screen timer code (PR label `human-reviewed`).

## Report back and update progress

NPC reference values reproduced (table), Monte Carlo timings, PRs and SHAs, device test result, open issues. Update PROGRESS.md step 04. Next: `/inc1-05-results-history-modes`.

Notes from the user: $ARGUMENTS
