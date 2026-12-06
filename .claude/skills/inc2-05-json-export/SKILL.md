---
name: inc2-05-json-export
description: Increment 2, stream 5 (parallel). JSON backup export in the schema-v1 format behind the gate's step-up challenge, written to the cache directory, shared through the OS share sheet and deleted afterwards, with a launch sweep and an export notice.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i2-05 · JSON export (Increment 2)

Run as **persistence-dev** (own worktree; `npm ci`; branch `stream/i2-05-json-export`), or in a session `claude --worktree i2-05-json-export`.

## Goal

A parent can export a complete JSON backup of all data from the Data screen, after the step-up challenge, and the file never lingers on the device.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §1.2 S3, A21, A39, A43; §7.5 (JSON backup format, export hygiene; restore validation is Increment 4 but the format must already satisfy it), §8.2 Data and Parental gate (step-up), §13.3 rows on exports, §14.3 Security "Restore" bullet (the round-trip property comes in Increment 4).

## Inputs and dependencies

- v0.1 merged; the `StepUpChallenge` component from 03d.

## Files to create

- `src/db/backup/schema-v1.ts` (types and field limits for `format: "mathfacts-backup"`, `schemaVersion: 1`, `exportedAt`, `appVersion`, `profiles`, `gameCards`, `games`, `attempts`, `settings` with only the whitelisted keys `onboarding_done` and `last_profile_id`; never gate state), `snapshot.ts` (a consistent read in one transaction), `exportJson.ts` (`mathfacts-backup-YYYY-MM-DD.json`).
- `src/platform/share.ts` implementing the C8 share adapter: write to the **cache** directory with expo-file-system, open the share sheet with expo-sharing, delete the file when the sheet closes; a launch sweep deletes leftovers.
- `app/parent/data.tsx` (export section only for now): **Export backup (JSON)** behind the step-up challenge, a short notice that the file leaves the app once shared, progress, then the share sheet. Add a Data row to the parent dashboard. CSV, restore, reset and delete arrive in Increment 4.

## Contracts to honour

C5 (read APIs), C8 share adapter, C10 settings keys. If the backup types belong in a contract, the integration owner decides.

## Tests to write

- The export from a fixture database contains every row and only whitelisted settings; numbers are safe integers; no gate keys; `config_key` values match `configKey(config_json)`.
- Files are written under the cache directory, deleted after sharing (mocked adapter), and swept at launch.
- Step-up: export is unreachable without the six-digit challenge, and one pass allows one export.

## Acceptance criteria

- `npm run ci` green; on a phone, export opens the share sheet and the file is gone afterwards; the permission check still passes (expo-sharing's FileProvider not exported).

## Do not

- Write exports to the documents directory, or include gate state, diagnostics or undo files.
- Build restore (Increment 4) or add dependencies.

## Report back and update progress

Branch and SHA, files, tests, device check, change requests. Update PROGRESS.md i2-05 (or include the row text in your report).

Notes from the user: $ARGUMENTS
