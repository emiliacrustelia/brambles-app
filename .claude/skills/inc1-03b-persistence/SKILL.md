---
name: inc1-03b-persistence
description: Increment 1, days 2-3, stream B (parallel with 03a, 03c, 03d). SQLite client and migrations, repositories, the serialized write queue, the completion transaction, the startup sweep and the core queries (Q1, Q3-Q6), with better-sqlite3 SQL tests.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# 03b · Persistence: repositories, write queue, core queries (Increment 1, days 2–3)

Run this as the **persistence-dev** agent, or in a worktree session (`claude --worktree inc1-03b-persistence`). First run `npm ci`; work on branch `stream/inc1-03b-persistence` (or the worktree's branch).

## Goal

A reliable local data layer for Increment 1: open and migrate the database safely, write every attempt the moment it is scored, complete games atomically with the record lookup, sweep killed games at startup, persist gate state, and serve the queries the results and history screens need.

## Read first (only these ranges; `docs/PLAN-INDEX.md` has line numbers)

- PLAN §1.2 rows S17, S19, A7, A8, A13, A22, A23, A39, A42.
- PLAN §2.6 (completion transaction steps), §2.5 "App killed", §6.7 (open, pragmas, migrations, writes, pinning, safe mode), §6.11 "Startup sweep", §7.1–§7.3 (Q1, Q3, Q4, Q5, Q6; Q7–Q10 are Increment 2), §14.3 "SQL" bullets, §6.13 I/O error codes.
- Contracts: migration 0001, `src/db/schema.ts`, `src/db/types.ts`, `src/errors/codes.ts`, the shared repository contract tests from step 02.

## Inputs and dependencies

- Contracts v1 merged. No dependency on 03a, 03c or 03d.

## Files to create

- `src/db/client.ts`: `openDatabaseSync('mathfacts.db')`, `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`, run the bundled migrations before the splash hides; on failure return a typed `DB_OPEN_FAILED` / `DB_MIGRATION_FAILED` so the app can show the safe-mode screen (§8.2 Startup). Report `select sqlite_version()` once in development builds only, through the `log()` wrapper (unverified in §13.4), and confirm ≥ 3.25.
- `src/db/writeQueue.ts`: a serialized async queue; each attempt insert is enqueued immediately; failures map to typed codes (`DB_WRITE_FULL`, …) without row data.
- `src/db/repos/profiles.ts`, `cards.ts`, `games.ts`, `attempts.ts`, `settings.ts` implementing `src/db/types.ts`:
  - profiles: list, get, create (uses the C10 nickname validator, maps the UNIQUE violation to a "duplicate" result), update; at most 8 profiles (A22); new profiles get the schema defaults (`theme_pref 'auto'`, `light_theme 'sunnySquares'`, `sound_on 0`, `haptics_on 1`).
  - cards: list for a profile (recent first), upsert by `(profile_id, config_key)` (a setup identical to an existing card reuses it, §8.2), touch `last_played_at`.
  - games: `start` (inserts `in_progress` with seed, rules and app version, theme id), `complete` in one `withTransactionAsync` (Q5 prev best → `record_state` first/new_record/matched/none → status, score, ended_at, game_ms, paused_ms, NPC totals, versus result; §2.6), `abandon(reason)`, `sweepInProgress()` (→ `abandoned`, reason `killed`).
  - attempts: insert through the write queue.
  - settings: typed get/set for the `app_setting` keys (JSON values), including `gate_failures` and `gate_locked_until`.
- `src/db/queries/results.ts` (Q1, Q3, Q4), `records.ts` (Q5, plus "best for this exact setup" for the setup summary and card labels), `history.ts` (Q6), all hand-written SQL with bound parameters and typed rows.
- `test/sql/` harness: better-sqlite3 running the same migration SQL; fixtures for profiles, games and attempts.

## Contracts to honour

C4, C5, C9, C10. Run the shared repository contract tests from step 02 against the real repositories (the same suite the fakes pass). Change requests go to the integration owner.

## Tests to write

- Q1/Q3/Q4 on fixture games (ties in slowest-10 broken by seq; "ran out" rows); Q5 ignores in-progress, abandoned and the current game; Q6 best-so-far per config key, completed games only, newest first, limit 50.
- Completion transaction: record states first / new_record / matched / none; rollback leaves the game `in_progress`; the A23 invariant `game.score = SUM(points)` for completed games.
- Startup sweep marks every `in_progress` game `abandoned` with reason `killed`; abandoned attempts remain (they count for familiarity, A7).
- Write queue keeps insertion order under concurrent enqueues; a failing insert surfaces a typed code and never includes values.
- Settings round-trip for gate keys; profile limit of 8; duplicate nickname in different case refused.

## Acceptance criteria

- `npm run test:sql`, `npm test`, `npm run typecheck`, `npm run lint` pass; the shared contract suite passes against the real repositories.
- No SQL built by string concatenation of values or identifiers; no `console`; no row data in errors.

## Do not

- Change the schema or add a migration (contract change through the integration owner).
- Implement Q7–Q10, export, restore or reset (Increments 2 and 4).
- Add dependencies.

## Report back and update progress

Branch and head SHA, repositories and queries implemented, SQL test results, the SQLite version found, any Drizzle/expo-sqlite API surprises, change requests, anything not finished. Update `docs/PROGRESS.md` step 03b (or include the row text in your report if you run as a subagent).

Notes from the user: $ARGUMENTS
