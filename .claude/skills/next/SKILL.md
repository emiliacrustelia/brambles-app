---
name: next
description: Show project status and the next command to run. Reads docs/PROGRESS.md and git state, then names the next step(s), what can run in parallel, and any human checkpoint that is due.
argument-hint: "[optional question, e.g. 'what is blocking 04?']"
disable-model-invocation: true
---

# /next · status and what to run next

Read-only. Do not change code. You may only edit `docs/PROGRESS.md` to fix an obviously stale "Current" block, and only after telling the user.

## Do

1. Read `docs/PROGRESS.md` in full.
2. Run `git status --short`, `git branch --show-current`, `git log --oneline -5` and `git worktree list` (skip any that fail, for example before `git init`).
3. Work out the next step from the dependency table below and the statuses in PROGRESS.md:
   - a step is **ready** when every step it depends on is `done` (or `skipped` with a reason);
   - list every ready step; say which ready steps can run at the same time;
   - if a step is `in progress`, say so first and suggest finishing it (or show what is left, from its Notes);
   - if a step is `blocked`, show the blocker.
4. List human checkpoints that are due now (by day and by finished steps) and not yet `done`, and remind the user of the daily smoke test (`docs/SMOKE-TEST.md`) from day 4 on.
5. Flag anything inconsistent: uncommitted changes on `main`, leftover worktrees whose stream is `done`, open contract change requests, scope slips that need a decision.

## Dependency table

| Step | Command | Depends on | Can run in parallel with |
| --- | --- | --- | --- |
| 00 | `/inc1-00-preflight-human-checklist` | — | 01 (humans keep working on accounts) |
| 01 | `/inc1-01-bootstrap-p0` | git repo exists | 00's human tasks |
| 02 | `/inc1-02-contracts` | 01 | the first EAS dev build |
| 03 | `/inc1-03-streams-launch` | 02 merged to `main` | — (it starts 03a–03d) |
| 03a | `/inc1-03a-engine` | 02 | 03b, 03c, 03d |
| 03b | `/inc1-03b-persistence` | 02 | 03a, 03c, 03d |
| 03c | `/inc1-03c-ui-keypad-theme` | 02 | 03a, 03b, 03d |
| 03d | `/inc1-03d-gate-profiles-setup` | 02 | 03a, 03b, 03c |
| 03z | `/inc1-03z-streams-merge` | 03a, 03b, 03c, 03d | — |
| 04 | `/inc1-04-npc-play-loop` | 03z | — |
| 05 | `/inc1-05-results-history-modes` | 04 | — |
| 06 | `/inc1-06-device-hardening` | 05 | — |
| 07 | `/inc1-07-release-v0.1` | 06 | — |
| i2-00 | `/inc2-00-kickoff` | 07 | — |
| i2-01…05 | `/inc2-01-adaptive-practice`, `/inc2-02-fact-maps`, `/inc2-03-charts`, `/inc2-04-custom-npc`, `/inc2-05-json-export` | i2-00 | each other |
| i2-06 | `/inc2-06-release-v0.2` | i2-01…05 | — |
| i3-00 | `/inc3-00-kickoff` | i2-06 | — |
| i3-01, i3-02, i3-04 | `/inc3-01-themes-and-picker`, `/inc3-02-sound`, `/inc3-04-diagnostics` | i3-00 | each other |
| i3-03 | `/inc3-03-accessibility` | i3-01 merged | i3-02, i3-04, i3-05 |
| i3-05 | `/inc3-05-native-modules` | i3-04's event schema merged | i3-01…03 |
| i3-06 | `/inc3-06-release-v0.3` | i3-01…05 | — |
| i4-00 | `/inc4-00-kickoff` | i3-06 | — |
| i4-01, i4-02, i4-03 | `/inc4-01-restore-undo-delete`, `/inc4-02-csv-backup-privacy`, `/inc4-03-maestro-e2e` | i4-00 | each other |
| i4-04, i4-05 | `/inc4-04-device-matrix-power-playtest`, `/inc4-05-release-verification` | i4-01…03 | each other |
| i4-06 | `/inc4-06-store-submission` | i4-04, i4-05 | — |

Parallel steps run either in separate worktree sessions (`claude --worktree <name>`, then the command) or through the increment's launch/kickoff command, which delegates them to subagents in their own worktrees. See README "Running parallel streams".

## Reply format

Keep it under 20 lines:

```
Status: Increment N, day D. Last done: <step> (<date>).
In progress: <steps or none>
Next: <command> — <one-line goal>
Also ready (parallel): <commands or none>
Human checkpoints due: <list or none>
Warnings: <list or none>
```

User's question, if any: $ARGUMENTS
