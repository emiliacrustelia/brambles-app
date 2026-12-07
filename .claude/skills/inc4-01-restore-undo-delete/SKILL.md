---
name: inc4-01-restore-undo-delete
description: Increment 4, stream 1. Restore from JSON backup with the full A41 validator and fast-check fuzzing, pre-restore snapshot, startup safe mode, 24-hour undo snapshots, reset a child, delete profile and delete all - each behind the step-up challenge and hold-to-confirm.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i4-01 · Restore, undo, reset and delete (Increment 4)

Run the data layer as **persistence-dev** and the screens as **ui-dev** on branch `stream/i4-01-restore` (own worktrees; `npm ci`), or one session `claude --worktree i4-01-restore`.

## Goal

A parent can restore a backup safely, undo a destructive change within 24 hours, reset a child's progress, delete a profile or delete everything, and no hostile or broken file can crash the app or change data.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §1.2 A21, A39, A41; §7.5 (restore validation steps 1–6, undo snapshots); §6.7 (safe mode, pre-restore snapshot, raw-database recovery export); §8.2 Data, Profile add/edit (reset and delete), Startup (migration failure state); §13.3 restore row; §14.3 Security "Restore (A41)" bullet; `docs/threat-assessment.md` T15.
- Contracts: C5, C10, the backup types from i2-05.

## Inputs and dependencies

- v0.3 merged; JSON export (i2-05) merged; `StepUpChallenge` (03d).

## Files to create

- `src/db/backup/validateBackup.ts` (one pure function, steps 1–5 of §7.5: 64 MB cap before reading; JSON depth ≤ 8; `format`/`schemaVersion` match, newer rejected; no unknown keys; no `__proto__`/`constructor`/`prototype`; safe integers in column ranges; string limits; nicknames per A22/A42; enums match CHECK sets; ≤ 8 profiles; unique IDs; referential integrity; `config_json` passes `validateConfig` and its key matches; completed `game.score` equals the attempt sum; settings whitelist only).
- `restoreJson.ts` (step 6: pre-restore snapshot, one transaction, `PRAGMA foreign_key_check`, rollback on any error, `restore_in_progress` marker; a launch that finds the marker starts in safe mode).
- `snapshot.ts` additions: undo snapshots in `undo/undo-<timestamp>.json` in the private documents area (outside the SQLite folder), written before Delete all, Restore, Delete profile and Reset; **Undo last change** for 24 hours; deleted after 24 hours or when replaced.
- Data screen: Restore (document picker → preview "3 children, 120 games, 6,400 answers. This replaces everything on this device." → hold-to-confirm), Reset a child's progress (keeps profile and cards), Delete all data (back to Welcome; also empties `diagnostics.db`), Undo last change; each behind the step-up challenge; restore errors (wrong file, over 64 MB, newer schema, corrupt or inconsistent rows) change nothing.
- Profile edit: Reset progress and Delete profile with step-up, a 3 s hold-to-confirm and the named consequence ("Deletes Maya's 42 games. This can't be undone.").
- Safe-mode screen: gated export of the raw database (consistent snapshot: WAL checkpoint, then copy, A43), restore the pre-restore snapshot, or delete all data.

## Contracts to honour

C5 (add repository methods through the integration owner), C8 document picker and share adapters, C10 settings whitelist. Schema unchanged.

## Tests to write

- Corrupt-file corpus, each rejected with the database unchanged: 0 bytes, 64 MB + 1, nesting deeper than 8, `1e400`, `__proto__` keys, bidi and zero-width nicknames, duplicate IDs, a nickname differing only in case, unknown keys, a score mismatch, a `config_key` mismatch, gate keys in settings.
- fast-check: any generated valid backup survives export → restore → export unchanged; mutated JSON never crashes the validator or changes state.
- Undo restores the exact pre-change state within 24 hours and is gone after (fake clock); the marker triggers safe mode; reset keeps profile and cards; delete profile cascades.
- Step-up required for each action; one pass allows one action.

## Acceptance criteria

- `npm run ci` green; export → delete all → restore gives identical Q1–Q8 results on a fixture (PLAN §15 P6); on a phone, restore of a real export works and a corrupt file shows the error with nothing changed.

## Do not

- Read gate state from a backup; write undo files where OS backups include them.

## Report back and update progress

Branch and SHA, files, test counts, corpus results, device check. Update PROGRESS.md i4-01 (or include the row text in your report).

Notes from the user: $ARGUMENTS
