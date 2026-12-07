---
name: inc4-00-kickoff
description: Increment 4, day 26. Launches the final streams (restore/undo/delete, CSV/backup rules/privacy policy, Maestro E2E), queues device matrix, power, playtest round 2 and release verification, and lines up the store-submission human tasks.
argument-hint: "[subagents | sessions] (default: ask)"
disable-model-invocation: true
---

# Increment 4 · Kickoff (about days 26–40)

## Goal

Finish v1.0 and submit it: restore and undo, reset and delete, CSV export, Android backup rules, the privacy policy, Maestro end-to-end flows, the device matrix, playtest round 2, the power drain test, release verification (A44) and store submission to the Apple Kids Category and Google Play Families.

## Read first

- `docs/PROGRESS.md`, `docs/CONTRACTS.md`, `docs/ACCOUNTS.md`.
- PLAN §15 P6–P8 rows, §11.1–§11.6, §16.2 open questions 2, 8 and 9 (age bands, restore in v1, publishing details).

## Preconditions

- v0.3 signed off; `main` green; closed test has run 14 days (or will by submission).
- Client answers recorded for: Apple age band and Google target ages (recommendation Apple 6–8; Google 6–8 and 9–12), app name and branding, privacy-policy host and contact email, developer account type. Missing answers block `/inc4-06-store-submission`, not the streams.

## Streams and order

| Stream | Command | Agent | Owns | Start |
| --- | --- | --- | --- | --- |
| i4-01 | `/inc4-01-restore-undo-delete` | persistence-dev + ui-dev | `src/db/backup/{restoreJson,validateBackup}.ts`, undo snapshots, reset/delete, safe mode, Data screen | day 26 |
| i4-02 | `/inc4-02-csv-backup-privacy` | persistence-dev + release-engineer | `src/db/backup/{exportCsv,csvEscape}.ts`, `plugins/withBackupRules.ts`, WAL checkpoint, privacy policy | day 26 |
| i4-03 | `/inc4-03-maestro-e2e` | release-engineer + ui-dev | `e2e/**`, `e2e` EAS profile, CI e2e job | day 26 |
| i4-04 | `/inc4-04-device-matrix-power-playtest` | main session + humans | `docs/DEVICE-MATRIX.md`, drain-test scripts, `docs/PLAYTEST-2.md` | after i4-01…03 merge |
| i4-05 | `/inc4-05-release-verification` | release-engineer + test-and-security-reviewer | verification scripts and golden files | after i4-01…03 merge |
| i4-06 | `/inc4-06-store-submission` | release-engineer + humans | store metadata, review notes, submission | after i4-04, i4-05 |

Ask the **integration-owner** about contract changes first (backup types, document picker adapter, undo snapshot API). Merge those first.

## Launch

As in `/inc1-03-streams-launch` (subagents with each skill's body as the task, in their own worktrees, or `claude --worktree <id>` sessions). Launch i4-01, i4-02, i4-03 now; queue the rest with triggers in PROGRESS.md. Merge each as it finishes through the integration-owner.

Human tasks to start now: recruit playtest round 2 (5–8 children aged 6–10 with parents, written consent), gather the device matrix (§14.3), Play App Signing and offline keystore copy, privacy-policy domain with registrar lock (A37).

## Acceptance criteria

- Three streams running, three queued; human tasks assigned with dates; open client answers listed.

## Report back

Streams, branches, queued triggers, contract changes, human-task owners and dates. Next: wait for streams.

Argument: $ARGUMENTS
