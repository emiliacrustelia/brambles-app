---
name: inc1-03a-engine
description: Increment 1, days 2-3, stream A (parallel with 03b, 03c, 03d). Pure-TypeScript engine - RNG, facts, shuffle bag selector, scoring, config key, the step reducer for Sprint/Countdown/Versus with pause and pause cap, deadlines and display timing - with tests from the first commit.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# 03a · Engine: reducer, shuffle bag, deadlines, display timers (Increment 1, days 2–3)

Run this as the **engine-dev** agent, or in a worktree session (`claude --worktree inc1-03a-engine`). First run `npm ci`; work on branch `stream/inc1-03a-engine` (or the worktree's branch).

## Goal

A deterministic, pure engine that plays all three modes correctly on a fake clock: every rule in PLAN §2 and §3, the bag selector (Practice focus Off), pause and the 10-minute cap, and the display-timing helpers that let the UI step timers without intervals. The real NPC sampler comes on day 4; today Versus runs against the `NpcModel` interface with a scripted fake.

## Read first (only these ranges; `docs/PLAN-INDEX.md` has line numbers)

- PLAN §1.2 rows S7, S9, S11–S16, A4–A9, A13, A29, A31, A33.
- PLAN §2.1–§2.7 in full (outcomes, keypad, feedback, countdown, game time, the three modes, pause and cap, config key code, state machine, engine contract, deadline table).
- PLAN §3.1–§3.2 (facts, axes, pools, bag rules, RNG), §5.4 (NPC scheduling inside the engine), §6.4 (clock and determinism), §6.9 "Display timers" and "Timer" bullets (stepping rules), §14.2 (every row except Adaptive practice, NPC and Familiarity).
- Contracts: `src/engine/game/types.ts`, `src/engine/selector.ts`, `src/engine/ports.ts`; fakes in `test/fakes/`.

## Inputs and dependencies

- Contracts v1 merged (step 02). No dependency on 03b, 03c or 03d.

## Files to create

- `src/engine/rng.ts`: splitmix32, sfc32 as plain-data state, stream derivation from (seed, label).
- `src/engine/facts.ts`: `makeFact`, `factId`, pools per operation subset (169/169/169/156), axis mapping (§3.1).
- `src/engine/bag.ts`: the shuffle bag implementing `Selector` (Off): Fisher–Yates on the child stream, refill without an immediate repeat, voided facts reinserted at a random later position, `pick` reason `'bag'` (§3.2, A6, A9).
- `src/engine/scoring.ts`: points table, score, accuracy (`—` when right + wrong = 0).
- `src/engine/config.ts`: `RULES_VERSION`, `configKey` exactly as §2.6, `validateConfig` (Sprint 180–600 s in 60 s steps; Countdown 2–20 s; Versus fixed 300 s; non-empty ops; focus; NPC presets and custom ranges and steps from §5.1 and A12).
- `src/engine/game/step.ts`: `createGame` and the pure `step` reducer: Ready → Countdown (3 s) → Answering → Feedback (400 ms right; `wrongAnswerHoldMs` from `GameOptions` otherwise; `CONTINUE` allowed after 0.5 s) → … → Finished/Abandoned, exactly per §2.7. Keypad entry rules (§2.1). Sprint end at D with the problem dropped and the under-0.5 s rule; Countdown 20 problems with timeouts; Versus 300 s with NPC events applied in order up to `min(T, 300 000)` via `NpcModel` on the `'npc'` stream (§5.4). Pause voids the problem and returns its fact to the selector; resume runs the countdown; pause cap with wall-clock deltas, negatives as 0, 10:00 allowed and 10:00.001 abandons; double PAUSE is a no-op; END abandons with reason `user`. Effects exactly per §2.7 (`persistAttempt` with every `AttemptRecord` field including `firstKeyMs`, `keyPresses`, `afterCountdown`, `pick`; `finishGame`; `abandonGame`; `feedback`; `scheduleWake` with the earliest next deadline).
- `src/engine/game/deadlines.ts`: compute and process due deadlines in time order before any event (the §2.7 engine contract); a late WAKE never extends a game.
- `src/engine/game/display.ts`: next-visible-change delay for the m:ss readout and pebbles (1–1000 ms, landing exactly on the next second boundary, A33) and the stepped-timer schedule for Sprint and Versus (4–10 steps a second, default 5, one constant; monotonic fraction 1 → 0, A31).
- `src/engine/game/selectors.ts`: `view(state, now)` returning the contract's `GameView`.
- Tests next to each module (`*.test.ts`), plus `test/engine/scripts/` replay fixtures.

## Contracts to honour

C1, C2, C3 exactly. If something is missing (for example a field the UI needs in `GameView`), stop that part and report a change request to the integration owner; continue with the rest.

## Tests to write (Jest + fast-check, timestamped event scripts on the fake clock)

All §14.2 rows for Scoring, Keypad entry, Sprint, Countdown, Versus (with the scripted NPC), Pause (except the startup sweep, which is 03b), Generator, Config and records (config key part), Replay, and Display timing. In particular:

- Sprint ends at exactly D of game time; the on-screen problem is dropped and not persisted; the clock rests during feedback; a ✓ stamped after the end is ignored.
- Countdown: exactly 20 scored problems; timeout at L gives `timed_out`, 0 points, partial entry discarded.
- Versus: NPC outcomes applied in order; an NPC problem finishing after 300 s dropped; NPC rests during feedback and pause; win, loss, tie.
- For all 15 operation subsets: pool sizes; one bag cycle holds each fact once; no immediate repeat across 50 refills (fast-check over seeds); − and ÷ answers in 0–12; same seed, same sequence; child input never changes the NPC stream.
- Replay: a recorded script and seed reproduce the final state byte for byte.
- `src/engine` line coverage ≥ 95%.

## Acceptance criteria

- `npm test -- src/engine`, `npm run typecheck`, `npm run lint`, `npm run check:engine-tests` pass; coverage ≥ 95% for the modules above.
- No imports from react, react-native or expo; no `Date.now`, `performance.now`, `Math.random` or timers in `src/engine`.
- Branch committed (small commits, tests in the same commit as the code).

## Do not

- Edit contract files, `package.json` or configs; add dependencies.
- Implement the NPC sampler, adaptive selector, familiarity or histogram (day 4 and Increment 2).
- Change any number the plan specifies.

## Human checkpoint

Timer, pause and deadline logic needs human review before merge (PR label `human-reviewed`). Point the reviewer to `deadlines.ts`, the pause handling in `step.ts`, `display.ts` and their tests.

## Report back and update progress

Branch and head SHA; modules and test counts; coverage; any ambiguity (with the choice made and the plan section); change requests; anything not finished. Update `docs/PROGRESS.md` step 03a (if you cannot edit it because you run as a subagent in another worktree, include the exact row text in your report so the launcher records it).

Notes from the user: $ARGUMENTS
