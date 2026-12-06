---
paths:
  - "src/db/**"
  - "test/sql/**"
---

# Data rules (PLAN §6.7, §7, §4.8)

- The schema is migration 0001 and covers every column in §7.1 (including the §4.8 adaptive inputs). No new migration without the integration-owner: later increments must not need a data-losing migration.
- `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON` at open. Attempts are written the moment they are scored, through the serialized write queue. Game completion (Q5 record lookup + update) is one transaction (§2.6).
- Analytics queries are hand-written SQL with bound parameters only (never string-built identifiers; CVE-2026-39356 context in §13.4). Each query has a better-sqlite3 test running the same migration SQL (§14.3).
- The A23 invariant holds: `game.score = SUM(attempt.points)` for completed games.
- Repositories throw typed `AppError` codes from `src/errors/codes.ts` (`DB_OPEN_FAILED`, `DB_WRITE_FULL`, …). Never put nicknames, answers or SQL values in an error or a log line.
