---
name: inc2-03-charts
description: Increment 2, stream 3 (parallel). Hand-drawn react-native-svg charts - the results time-per-problem histogram (Q2), the history points line with best-so-far step and record markers, stacked outcome bars, lifetime totals (Q7), Versus win/loss/tie - each with an accessible summary and a table toggle. Also picks up any Increment 1 slips (history, slowest 10).
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i2-03 · Charts (Increment 2)

Run as **ui-dev** (own worktree; `npm ci`; branch `stream/i2-03-charts`), or in a session `claude --worktree i2-03-charts`.

## Goal

Results and progress screens gain the plan's charts, drawn with react-native-svg (no chart library), accessible and calm.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §6.8 (charts and accessibility), §7.3 Q2, Q6, Q7, §8.2 Results "Time per problem" and Progress / history, §9.7 note on `skipSoft` fills, §10.1 "Never colour alone", §14.3 component bullets for results.
- `docs/PROGRESS.md` "Scope slips" (Increment 1 items to absorb).

## Inputs and dependencies

- v0.1 merged.

## Files to create

- `src/engine/histogram.ts`: bin rules (modes 1 and 3: 2 s bins with a last bin "10 s+"; mode 2: bins of ⌈L/6⌉ s plus a separate "ran out" bin), pure with tests.
- `src/db/queries/results.ts` Q2 and `history.ts` Q7 (lifetime totals, completed games only).
- `src/ui/charts/Histogram.tsx` (stacked by outcome, hatched wrong segments, skipped segments with a 1 px `status.skip` outline and a dot pattern, legend with icons), `PointsLine.tsx` (last 10 / last 30 / all, best-so-far step line, record markers), `OutcomeBars.tsx` (right/skipped/wrong per game).
- Results screen: the histogram section with "Show as table". Progress screen: points line, setup filter chip when the child has several cards for the mode, outcome bars, lifetime totals, Versus win/loss/tie counts, the game list (from v0.1). Each chart has an `accessibilityLabel` summary ("Points per game, last 10 Sprints, from 31 to 50, best 50 today") and a table toggle.
- If Increment 1 slipped history or slowest 10, build them here first.

## Contracts to honour

C5 query rows (Q2, Q7 row types through the integration owner if missing).

## Tests to write

- Histogram bins for all modes and edges (including "ran out"); SQL tests for Q2 bins and Q7.
- Component tests: summaries and table toggles; one game (single point, no line); no games ("No Countdown games yet"); hatching and outlines present so outcomes never rely on colour; no live animation on these screens when idle.

## Acceptance criteria

- `npm run ci` green; charts render on a phone from real games; screen-reader summaries read sensibly.

## Do not

- Add a chart library or Skia; animate charts in loops.

## Report back and update progress

Branch and SHA, charts, tests, slips absorbed, change requests. Update PROGRESS.md i2-03 (or include the row text in your report).

Notes from the user: $ARGUMENTS
