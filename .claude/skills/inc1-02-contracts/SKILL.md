---
name: inc1-02-contracts
description: Increment 1, day 1 (afternoon). The integration-owner writes the day-1 contracts - engine types, Selector interface, ports, migration 0001 with every planned column, repository/query/store APIs, variant props, platform adapters, error codes, nickname validator, route map - plus test fakes, so four streams can build in parallel on days 2-3.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# 02 · Contracts (Increment 1, day 1)

## Goal

Freeze the interfaces the four parallel streams build against, so days 2–3 need no coordination beyond these files. Delegate the writing to the **integration-owner** subagent (it is the only agent allowed to change contracts); review its result in this session.

## Read first (only these ranges; `docs/PLAN-INDEX.md` has line numbers)

- `docs/CONTRACTS.md` (the list C1–C11 and the change procedure).
- PLAN §2.1–§2.7 (outcomes, modes, pause, config key code, state machine, `EngineEvent`/`Effect`/`step`, deadline table).
- PLAN §3.1–§3.2 (Fact, makeFact, factId, shuffle bag, RNG streams), §4.3 and §4.8 (Selector and the attempt columns), §5.2 and §5.4 (NPC process and scheduling).
- PLAN §6.4–§6.7, §6.9–§6.11 (clock, Zustand store, router guard, persistence, timers, AppState), §6.13 error taxonomy table.
- PLAN §7.1–§7.3 (schema, indexes, queries Q1–Q10 with §4.8), §8.1–§8.2 (routes and screens), §9.3–§9.4 (variant components and theme resolution).
- `docs/threat-assessment.md`: search "Normalise nicknames" for the nickname rules (A42).

## Inputs and dependencies

- Step 01 merged to `main`; CI green. Work on branch `contracts/day1`.

## Files to create (all start with the CONTRACT header from `docs/CONTRACTS.md`)

- **C1 `src/engine/game/types.ts`**: `Op`, `Digit`, `Outcome` (`right|wrong|skipped|timed_out`), `PickReason` (exactly the §7.1 `pick` CHECK set), `Mode`, `Focus` (`off|gentle|strong`), `NpcConfig` (presets and custom with `accuracyPct`, `skipPct`, `avgSec`), `GameConfig` (discriminated by mode, field names exactly as the §2.6 `configKey` code uses them: `durationSec`, `perProblemSec`, `npc`, `focus`, `ops`), `Fact` and `FactId` (§3.1), `EngineEvent` and `Effect` exactly as §2.7, `AttemptRecord` (one field per engine-known `attempt` column: seq, op, fact row/col, operands, correct and given answer, outcome, points, `shownAtMs`, `responseMs`, `firstKeyMs`, `keyPresses`, `afterCountdown`, `pick`), `GameSummary` (fields written on completion, §2.6 step 3), `GameState` (plain serialisable data, including selector and RNG state, so `step` stays pure), `GameView` (what the UI reads: phase, entry, problem, feedback, scores, NPC score and leader, remaining game ms, problem remaining ms, countdown progress "k of 20", pause-cap state), `GameOptions` (the resolved theme's `wrongAnswerHoldMs`, A4), and the signatures of `createGame(config, ids, stats, now, options)`, `step(state, event)`, `view(state, now)`, `configKey(config)`, `validateConfig(input)` and `RULES_VERSION = 1`.
- **C2 `src/engine/selector.ts`**: the `Selector` interface with `pick`, `record` and `void` (§4.8), written so the reducer stays pure (methods take selector state and return new state, no hidden mutation), `FactStatsSnapshot` (raw Q9/Q10 rows per operation plus `startedAt`, §4.8), and `AttemptTiming`. The shuffle bag (Off) and the adaptive selector (Increment 2) both implement it.
- **C3 `src/engine/ports.ts`**: `Clock`, `WallClock` (§6.4), a functional `Rng` (sfc32 state as plain data, seeded via splitmix32 from game seed and stream label `'child'` or `'npc'`, §3.2), and `NpcModel` (sample one problem: time, outcome, exactly three uniforms, §5.2).
- **C4 migration 0001 and `src/db/schema.ts`**: every table, column, default, CHECK, UNIQUE (including `UNIQUE (nickname COLLATE NOCASE)`, A42), foreign key with cascade rule, and every index from §7.1, §7.2 and §4.8 — including the adaptive inputs (`first_key_ms`, `key_presses`, `after_countdown`, `pick`), `theme_pref` default `'auto'` and `light_theme` default `'sunnySquares'` (A35), and the NPC and record columns, so no later increment needs a data-losing migration. If drizzle-kit cannot express a constraint, write the migration as custom SQL and keep `schema.ts` as its typed mirror. Generate the bundled migrations module.
- **C5 `src/db/types.ts`**: repository interfaces (`ProfilesRepo`, `CardsRepo`, `GamesRepo` with `start`, `complete` (one transaction: Q5 prev best, record state, update, §2.6), `abandon(reason)`, `sweepInProgress()`; `AttemptsRepo`; `SettingsRepo`), the serialized `WriteQueue`, typed row interfaces for Q1–Q10, and the `app_setting` keys with their JSON value shapes (`onboarding_done`, `last_profile_id`, `gate_failures` (misses and lockout count, for the 30 s / 2 min / 10 min escalation), `gate_locked_until`, `restore_in_progress`).
- **C6 `src/state/types.ts`**: `AppStore` (active profile, gate unlock-until, lock(), idle tracking, cooldown state read from settings, notices) and `SessionStore` (`state`, `begin(config, ids, stats, options)`, `send(event)`, `end()`), and the effect-runner signature (§6.5).
- **C7 `src/ui/variants/types.ts` and `src/theme/types.ts`**: props for all nine variant components in §9.3 (`TimerProps` exactly as §9.3; `AnswerSlotProps`; `KeypadProps`/`KeyProps` with `index` for `keyCornersAt`; `CountdownProgressProps`; `HeatMapCellProps` taking the §7.4 `CellStatus`; `AnswerFeedbackProps`; `ScreenBackgroundProps`; `DecorationsProps`; `OpponentBadgeProps`), plus `ThemePref = ThemeId | 'auto'` and the resolver signature `resolveTheme(pref, lightTheme, colorScheme, available)` (§9.4). Import variant unions from `@/theme/themes` (never redefine them).
- **C8 `src/platform/types.ts`**: adapters for clock, wall clock, AppState, haptics (`HapticHint` from themes.ts), keep-awake, frame rate, share, sound, document picker.
- **C9 `src/errors/codes.ts`**: the §6.13 code list as a string union, warning reason codes, and `AppError` whose message is its code only (no free text, ever).
- **C10 `src/features/profiles/nickname.ts`**, written in full with tests: NFC-normalise; reject C0 and C1 controls, bidi controls (U+202A–U+202E, U+2066–U+2069) and zero-width characters (U+200B–U+200D, U+FEFF); trim; require 1–16 user-perceived characters (use `Intl.Segmenter` when present, fall back to code points, and test both paths) **and** at most 16 code points so the SQL `length()` CHECK never fails. Return `{ ok: true, value }` or `{ ok: false, reason: 'empty' | 'too_long' | 'bad_chars' }`; duplicates are the database's job.
- **C11 `docs/ROUTES.md`**: every route from §6.3 with params, whether it is gated, and the increment that implements it.
- **Test fakes (not contracts), `test/fakes/`**: `FakeClock` (§6.4), fake wall clock, in-memory implementations of every C5 repository and the write queue, fake platform adapters that record calls, and a scripted `NpcModel`. They let 03a, 03c and 03d run before 03b lands.
- Update `docs/CONTRACTS.md`: status `v1` for each contract and a changelog row "1 · <date> · all · initial contracts".

## Contracts to honour

The plan. Field names, enum values and numbers must match PLAN §2, §3, §4.8, §5, §7 exactly; cite the section in a doc comment on each type.

## Tests to write

- Compile-time type tests (a `*.test-d.ts` or `tsc` fixture) that the §2.6 `configKey` code type-checks against `GameConfig`.
- SQL test (better-sqlite3, the generated migration SQL): every §7.1 column exists with its type and default (via `PRAGMA table_info`); every §7.2 index exists; CHECKs reject ÷ with row 0, a bad outcome, points other than 3/0/−1, `light_theme = 'lanternHour'`; `UNIQUE (nickname COLLATE NOCASE)` rejects "maya" when "Maya" exists and allows it after deletion; `theme_pref` defaults to `'auto'`; deleting a profile cascades to cards, games and attempts; deleting a card sets `game.card_id` to NULL.
- Nickname validator unit and fast-check tests (bidi, zero-width, emoji, 16/17 characters, NFC).
- Fakes behave like the interfaces (a shared contract test suite that the real repositories will also run in 03b).

## Acceptance criteria

- Every C1–C11 file exists with the header and plan citations; `npm run ci` green; CI green on the PR.
- The migration contains every §7.1/§4.8 column and §7.2 index (the SQL test proves it).
- `docs/CONTRACTS.md` shows v1 and the changelog row; `npm run check:contracts` passes.

## Do not

- Write implementations beyond the nickname validator, the migrations module and the test fakes.
- Invent fields the plan does not have, or rename plan fields. Where the plan is silent, choose the minimal shape and note it in the report.
- Touch `src/theme/themes.ts`.

## Human checkpoint

The human reads `docs/CONTRACTS.md` and the PR summary (and adds the `human-reviewed` label, since `src/platform/` and `src/state/` are touched), then merges. Contracts are frozen from here; changes go through the integration-owner.

## Report back and update progress

Set step 02 to `done` in `docs/PROGRESS.md` with the merge SHA. Report each contract (file, main types, plan sections), any plan ambiguity and the choice made, and the SQL test results. Next: `/inc1-03-streams-launch` (or open four worktree sessions, see README).

Notes from the user: $ARGUMENTS
