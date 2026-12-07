---
name: inc2-00-kickoff
description: Increment 2, day 8. Plans and launches the five parallel streams (adaptive practice, fact maps, charts, custom NPC, JSON export) in their own worktrees, and starts the Google Play 12-tester/14-day closed test with the human.
argument-hint: "[subagents | sessions] (default: ask)"
disable-model-invocation: true
---

# Increment 2 · Kickoff (about days 8–14)

## Goal

Start Increment 2 (v0.2): fact maps and heat maps, adaptive practice (PLAN §4), charts, the custom NPC, and JSON export, built as parallel streams; and start Google Play's closed test now, because it needs 14 calendar days before production access.

## Read first

- `docs/PROGRESS.md` (Increment 1 slips carried over), `docs/CONTRACTS.md`, README "Running parallel streams".
- PLAN §11.3 (Play closed test), §15 P3–P4 rows (for the features moving here), §16.2 open questions 5 and 6.

## Preconditions

- v0.1 signed off (step 07 `done`); `main` clean and green; you are on `main`.
- Increment 1 slips (for example history or slowest 10) are assigned: history and slowest 10 go to `/inc2-03-charts`.

## Streams

| Stream | Command | Agent | Owns | Depends on |
| --- | --- | --- | --- | --- |
| i2-01 | `/inc2-01-adaptive-practice` | engine-dev (+ persistence-dev for Q9/Q10 if split) | `src/engine/adaptive/**`, `src/db/queries/familiarity.ts` (Q9/Q10 builder), session-store snapshot load, the Practice focus control in setup | — |
| i2-02 | `/inc2-02-fact-maps` | ui-dev | `src/engine/familiarity.ts`, Q8 in `src/db/queries/familiarity.ts` (coordinate with i2-01: one shared `last10` builder), `src/ui/charts/HeatMap*`, `app/child/[profileId]/progress/facts.tsx` | — |
| i2-03 | `/inc2-03-charts` | ui-dev | `src/engine/histogram.ts`, `src/ui/charts/{Histogram,PointsLine,OutcomeBars,Legend,Hatch}`, Q2 and Q7, results and progress screens | — |
| i2-04 | `/inc2-04-custom-npc` | ui-dev | setup screen Versus Custom controls | — |
| i2-05 | `/inc2-05-json-export` | persistence-dev | `src/db/backup/{exportJson,schema-v1,snapshot}.ts`, `src/platform/share.ts`, `app/parent/data.tsx` (export only) | — |

i2-01 and i2-02 both touch `src/db/queries/familiarity.ts`: i2-02 writes the shared `last10` builder and Q8 first; i2-01 adds Q9/Q10 on top (or the integration-owner splits the file before launch). Decide this before launching and note it in PROGRESS.md.

Contract check before launch: ask the **integration-owner** whether any stream needs a contract change (for example `GameView` fields for practice focus, or share adapter details). Make those changes first, on their own PR.

## Launch

Same two options as `/inc1-03-streams-launch`:

- **Subagents:** read each stream's skill file and pass its body as the task to the agent in the table (they run in their own worktrees; tell each to run `npm ci`, then `git switch -c stream/<id>`, commit, and report branch and SHA). Start them in one turn, in the background.
- **Sessions:** print `claude --worktree <id>` plus the command for each stream, one terminal each.

Mark all five `in progress` in PROGRESS.md. Merge each stream as soon as it reports done, through the **integration-owner** (PR, CI green, reviewer check, human approval), so later streams rebase early.

## Google Play closed test (human, today)

- Confirm the account type and the current closed-testing rule in Play Console (12 testers for 14 days at last check; the plan says verify).
- With the **release-engineer**: a store-signed Android App Bundle for the closed track (the `production` profile, or a `closed-test` profile with store distribution; like every non-development profile it blocks `INTERNET`). The human approves `eas build` and any credentials step (Play App Signing, A37). Upload it by hand or with `eas submit` to the closed testing track only (asks; never production).
- The human creates the closed track, the tester list (Google Groups or emails) and the opt-in link, and records the start date in PROGRESS.md. The 14 days end around day 22.

## Acceptance criteria

- Five streams running (or launched in sessions) with owners and branches in PROGRESS.md; file-ownership overlaps resolved.
- Closed test started with the required number of testers, start date recorded, or a dated reason why not.

## Do not

- Start streams before contract changes are merged.
- Push anything to a production track.

## Report back

Streams and branches, the familiarity-file decision, contract changes made, closed-test status and end date. Next: wait for streams; then `/inc2-06-release-v0.2`.

Argument: $ARGUMENTS
