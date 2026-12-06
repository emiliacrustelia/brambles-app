---
name: inc1-05-results-history-modes
description: Increment 1, day 5. The results screen (points, record badge, counts, accuracy, slowest 10, misses, Versus outcome), the history list, and Countdown and Versus playable end to end on phones. Applies the agreed slip rule if the day runs late.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# 05 · Results, history, Countdown and Versus (Increment 1, day 5)

## Goal

All three modes play end to end on phones and finish on a calm, detailed results screen; the child can browse past games in a history list.

## Read first (only these ranges; `docs/PLAN-INDEX.md` has line numbers)

- PLAN §2.3, §2.4, §2.6 (Countdown, Versus, record states and wording), §1.2 A3, A13.
- PLAN §7.3 Q1, Q3, Q4, Q5, Q6; §8.2 Results, Progress / history, Child home (abandoned notice); §10.2 (negative scores explained once; "Computer got more points this time").
- Contracts C1, C5; 03b's queries in `src/db/queries/`.

## Inputs and dependencies

- Step 04 done: Sprint plays on a phone; NPC merged.

## Parallel inside this step

Two independent pieces; run the first as a **ui-dev** subagent (own worktree, branch `stream/05-results`) while this session does the second, then merge both through the integration-owner:

1. Results screen and history list (UI over existing queries).
2. Countdown and Versus wiring end to end (setup → play → results), including the Versus scoreboard and the NPC wake-ups while the child is idle.

## Files to create

- `app/child/[profileId]/results/[gameId].tsx` and `src/features/results/`: points in the theme's `resultPoints` size with a true minus sign; record badge text for every `record_state` ("New record · Best was 41", "Matched your best", "First score for these settings", "Best is 63"); Versus line "You 47 · Computer 39 · You won" / "Computer won" / "Tie" with the opponent name from the theme; counts ✓ right, ↷ skipped, ✕ wrong with timed-out included in skipped and "3 ran out" beneath; accuracy (or "—"); slowest 10 (Q3: fact, "9.4 s" or "ran out", outcome icon); skipped or wrong list (Q4: "7 × 8 = 56 · you wrote 54", "12 − 5 = 7 · skipped", "8 + 7 = 15 · ran out"); actions Play again and Done (Fact map arrives in Increment 2; omit the button for now); opened from history it shows Back only; empty states. The first game that ends below zero shows once: "Wrong answers take away 1 point. Skipping takes away nothing." No histogram yet (charts are Increment 2).
- `app/child/[profileId]/progress/index.tsx` and `src/features/progress/`: mode tabs (Sprint, Countdown, Versus) and a list of completed games (date, setup, points, record marker, Versus result) from Q6, each opening its results. Charts, totals and filters are Increment 2. Child home gets a Progress button and the one-time abandoned-game notice.
- Countdown: per-problem timer variant, `<CountdownProgress>` (StarPath, "Problem 8 of 20"), timeouts with "Answer: n".
- Versus: scoreboard "You 24 · Computer 21" with cross-fade on change and the leader chevron; NPC score updates while idle via the engine's wake-ups; nothing about NPC problems shown.

## Contracts to honour

C1 `GameView`, C5 query rows. No schema change.

## Tests to write

- Results component tests from a fixture database: badge text for each `record_state`, Versus win/loss/tie lines, "ran out" counting, accuracy "—", both empty states, the negative-score line shown once.
- History: completed games only, newest first, opening results with Back only; empty state "No Countdown games yet".
- Countdown and Versus scripted sessions through the store: 20 problems; timeouts; NPC score changes with no child input; results reached via `router.replace` (Back goes home).

## Acceptance criteria

- `npm run ci` green; CI green on both PRs.
- On phones: one game of each mode from a saved card to results; history lists them; record badges correct across two games with the same setup.

## Slip rule (agreed)

If day 5 slips, the history list and the slowest-10 section move to Increment 2. Record the slip in PROGRESS.md "Scope slips" and add them to `/inc2-03-charts` notes. Do not cut Countdown, Versus or the core results.

## Do not

- Use red, confetti or "You lost!"; colour-only lead indicators.
- Add charts or fact maps (Increment 2).

## Human checkpoint

10-minute smoke test covering all three modes; log it. Decide on the slip rule if needed.

## Report back and update progress

PRs and SHAs, screens done, tests added, device results, any slip. Update PROGRESS.md step 05. Next: `/inc1-06-device-hardening`.

Notes from the user: $ARGUMENTS
