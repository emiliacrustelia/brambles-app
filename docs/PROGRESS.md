# Progress

Every step command updates this file when it finishes; `/next` reads it to tell you what to run. Statuses: `todo`, `in progress`, `done`, `blocked`, `skipped`. Keep entries short.

## Current

- Increment: 1 (v0.1)
- Day: 2
- Next command: `/inc1-03z-streams-merge` once 03a–03d report done; step 01 still needs the first Android EAS dev build

## Steps

| Step | Command | Increment / day | Depends on | Status | Date | Branch / commit | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 00 | `/inc1-00-preflight-human-checklist` | Inc 1 · day 1 | — | in progress | 2026-12-06 | main @ 7df0bfb | Toolchain: Node v26.14.0, npm 11.21.3 (updated from v25.2.1 / 11.6.2), git 2.54.0, repo OK, EAS CLI not installed (01 picks a version), Xcode 27.2 present, Android Studio absent (optional). Apple enrollment blocked on verification. Pending: MFA on Apple/GitHub/Google, Play Console account, contract approval. |
| 01 | `/inc1-01-bootstrap-p0` | Inc 1 · day 1 | 00 started | in progress | 2026-12-06 | main @ e49e5bd (PR #2) | PR #2 merged at e49e5bd; branch protection on `main` (9 required CI checks, PRs required, enforce admins). First Android EAS development build b681df5f-514a-4cc5-9062-aa17070b1d57 finished 2026-12-07 under @emilia.inmotion/mathfacts (project link and `EAS_NO_VCS=1` in PR from `chore/eas-link`: the repo's SHA-256 commit hashes are rejected by EAS). expo doctor: expo-asset peer added on that branch; expo 58.1.1, expo-file-system 58.0.16, expo-router 58.0.34 patches wait for the 7-day cooldown (2026-12-09). Remaining: install on the Android phone and open every stub route. Local `npm run ci` green (113 tests); `npm ci` clean with ignore-scripts; permission check passes development/preview/production prebuilds. iOS dev build waits on Apple enrollment (Simulator meanwhile). Versions vs §6.2: zustand 5.1.0 (not 5.0.16), drizzle-orm 0.45.4, ESLint 9.39.5 (Expo config doesn't support 10), TypeScript 6.0.3, eas-cli 27.11.0, setup-node v7.1.0. Migrations: scripts/gen-migrations.mjs (no babel-plugin-inline-import). better-sqlite3 13 ships prebuilt binaries: no rebuild needed in CI. Extra blocked Android permissions: READ/WRITE_EXTERNAL_STORAGE (expo-file-system), MODIFY_AUDIO_SETTINGS (expo-audio; verify playback in i3-02), SYSTEM_ALERT_WINDOW outside development. App ID placeholder com.example.mathfacts until §16.2 Q9. |
| 02 | `/inc1-02-contracts` | Inc 1 · day 1 | 01 | done | 2026-12-07 | main @ 27085ae (PR #5) | C1–C11 v1, migration 0001, test fakes and the shared repository contract suite; local `npm run ci` green. Also fixes `check:contracts` (diff context too small to see changelog rows). Merged with `human-reviewed`. |
| 03 | `/inc1-03-streams-launch` | Inc 1 · days 2–3 | 02 merged | done | 2026-12-07 | main @ 2b3d613 | Option A: four background subagents in worktrees under `.claude/worktrees/`, started 09:14 EST; preconditions checked (`npm run ci` green on main) |
| 03a | `/inc1-03a-engine` | Inc 1 · days 2–3 | 02 | done | 2026-12-07 | stream/inc1-03a-engine @ 3ccacb1 | rng, facts, bag, scoring, config, game/{rules,transitions,deadlines,step,selectors,display}; 197 engine tests (fast-check properties, 4 byte-for-byte replay fixtures), src/engine lines 100%; local `npm run ci` green; stays inside src/engine and test/engine, no impure calls. Gentle/Strong use the bag until inc2-01 (03d already saves focus `off`); Versus default NPC throws until 04. 13 plan-silent choices listed in the stream report (ties, late wakes, keyPresses, rounding…) for review. CRs to integration owner: CR1 pause cap not visible before RESUME (C1 `view`/WAKE need `wallNow`), CR2 `createGame` has no deps so NPC calibrates at START (C1). Pending: human review (`human-reviewed`), merge in 03z |
| 03b | `/inc1-03b-persistence` | Inc 1 · days 2–3 | 02 | done | 2026-12-07 | stream/inc1-03b-persistence @ ba8ccb6 | SqlDriver port (expo-sqlite in app, better-sqlite3 in tests), serial write queue, repos, Q1–Q10 (Q7–Q10 early: the C5 contract suite needs them); test:sql 69 pass, contract suite passes on real repos; no contract or config files touched. Open: `client.ts` untested until a dev build (also verifies expo-sqlite's SQLite ≥ 3.25); startup sweep call site not wired yet; Q6 adds `g.id` tie-breaker |
| 03c | `/inc1-03c-ui-keypad-theme` | Inc 1 · days 2–3 | 02 | done | 2026-12-07 | stream/03c-ui @ a1c3451 | ThemeProvider (A35 lock), resolver (`BUILT_THEMES` = Sunny Squares), fonts, contrast, 8 primitives, all Sunny Squares variants incl. WobblyGrid and Doodles (no slip), keypad, game components, `usePlayClock` (one timeout, 5 steps/s, no interval), static play preview; `npm test` 252 pass; contrast passes in all four themes (Sunny Squares timer 3.04, PLAN §9.7 says 1.67: test follows themes.ts); stays inside its folders. Merge to-dos: swap `src/ui/game/displayTiming.ts` for 03a's `display.ts`; Jest needs a Reanimated setup entry (hand mock `test/mocks/reanimated.tsx` meanwhile); leader chevron lives in Scoreboard (`OpponentBadgeProps` has no leader field). Dev-build check of the preview pending |
| 03d | `/inc1-03d-gate-profiles-setup` | Inc 1 · days 2–3 | 02 | done | 2026-12-07 | stream/03d-gate @ 6fdbe7e | Gate + step-up (30 s / 2 min / 10 min cooldown persisted in settings), returnTo allowlist, parent guard, Welcome, picker, dashboard, profile forms, setup (focus saved as `off`), child home and cards; `npm test` 195 pass; stays inside its folders. Merge to-dos: delete `src/features/_placeholders/` (theme, primitives, configKey stand-in, `services.ts` that imports `test/fakes` into app code), wire `bindGateToAppState`/`loadCooldown` at startup, game seed uses `Math.random` until step 04 (expo-crypto), ThemeProvider in the child layout. Change requests: profile colour palette needs designer confirmation; `docs/ROUTES.md` still names `STUB_HREFS`. Untested: parent guard and idle timer. Dev-build walkthrough pending |
| 03z | `/inc1-03z-streams-merge` | Inc 1 · end of day 3 | 03a–03d | in progress | 2026-12-07 | integrate/inc1-03z (from main 2c3eb99) | Streams on main: 03a #10 (e61e13a), 03b #11 (a7dd483), 03c #12 (2c3eb99); 03d comes in with this integration PR (merged on the branch, never alone). Wired: real repositories via `src/features/services.tsx` (no `test/` import in app code), startup sequence `src/features/startup/` (migrate → sweep → fonts → gate cooldown + AppState → last profile → splash; safe mode with typed code), `_placeholders/` deleted (03c primitives + Keypad, new Chip, `@/engine/config` with `validateConfig` before `cards.upsert`), child ThemeProvider, one timing helper (`engine/game/display.ts`), Reanimated Jest setup, single `en` object, C11 v3. Tests: startup order and safe mode, child theme, parent flow over better-sqlite3. Local `npm ci` + `npm run ci` green on a fresh clone (576 + 69 SQL). Pending: PR, `human-reviewed` label (src/state, src/platform; also the usePlayClock timer change in src/ui/game), dev-build walkthrough |
| 04 | `/inc1-04-npc-play-loop` | Inc 1 · day 4 | 03z | todo | | | |
| 05 | `/inc1-05-results-history-modes` | Inc 1 · day 5 | 04 | todo | | | |
| 06 | `/inc1-06-device-hardening` | Inc 1 · day 6 | 05 | todo | | | |
| 07 | `/inc1-07-release-v0.1` | Inc 1 · day 7 | 06 | todo | | | |
| i2-00 | `/inc2-00-kickoff` | Inc 2 · day 8 | 07 | todo | | | |
| i2-01 | `/inc2-01-adaptive-practice` | Inc 2 · days 8–12 | i2-00 | todo | | | |
| i2-02 | `/inc2-02-fact-maps` | Inc 2 · days 8–11 | i2-00 | todo | | | |
| i2-03 | `/inc2-03-charts` | Inc 2 · days 8–11 | i2-00 | todo | | | |
| i2-04 | `/inc2-04-custom-npc` | Inc 2 · days 8–9 | i2-00 | todo | | | |
| i2-05 | `/inc2-05-json-export` | Inc 2 · days 9–11 | i2-00 | todo | | | |
| i2-06 | `/inc2-06-release-v0.2` | Inc 2 · days 12–14 | i2-01…05 | todo | | | |
| i3-00 | `/inc3-00-kickoff` | Inc 3 · day 15 | i2-06 | todo | | | |
| i3-01 | `/inc3-01-themes-and-picker` | Inc 3 · days 15–20 | i3-00 | todo | | | |
| i3-02 | `/inc3-02-sound` | Inc 3 · days 15–17 | i3-00 | todo | | | |
| i3-03 | `/inc3-03-accessibility` | Inc 3 · days 18–22 | i3-01 merged | todo | | | |
| i3-04 | `/inc3-04-diagnostics` | Inc 3 · days 15–20 | i3-00 | todo | | | |
| i3-05 | `/inc3-05-native-modules` | Inc 3 · days 18–22 | i3-04 schema merged | todo | | | |
| i3-06 | `/inc3-06-release-v0.3` | Inc 3 · days 23–25 | i3-01…05 | todo | | | |
| i4-00 | `/inc4-00-kickoff` | Inc 4 · day 26 | i3-06 | todo | | | |
| i4-01 | `/inc4-01-restore-undo-delete` | Inc 4 · days 26–31 | i4-00 | todo | | | |
| i4-02 | `/inc4-02-csv-backup-privacy` | Inc 4 · days 26–29 | i4-00 | todo | | | |
| i4-03 | `/inc4-03-maestro-e2e` | Inc 4 · days 26–32 | i4-00 | todo | | | |
| i4-04 | `/inc4-04-device-matrix-power-playtest` | Inc 4 · days 31–35 | i4-01…03 | todo | | | |
| i4-05 | `/inc4-05-release-verification` | Inc 4 · days 33–36 | i4-01…03 | todo | | | |
| i4-06 | `/inc4-06-store-submission` | Inc 4 · days 37–40 | i4-04, i4-05 | todo | | | |

## Human checkpoints

| When | Task | Status | Date | Notes |
| --- | --- | --- | --- | --- |
| Day 1 | Apple Developer Program enrollment submitted (approval can take a day or two) | blocked | 2026-12-06 | Individual account submitted; identity verification issue to resolve with Apple. Mitigation: Android and iOS-simulator builds don't need it |
| Day 1 | Phishing-resistant MFA (passkeys or security keys) on Expo, GitHub, Apple and Google accounts | in progress | 2026-12-06 | Expo done; Apple and GitHub today; Google when the Play account is created |
| Day 1 | Contract approved | todo | 2026-12-06 | Pending with the client |
| Day 1 | Private GitHub repository created; branch protection on `main` requiring the CI checks (after 01) | done | 2026-12-06 | Repo created; branch protection on `main`: 9 required CI checks, PRs required, enforce admins |
| Day 1 | Review `.npmrc`, CI workflow and `app.config.ts` permissions (after 01); approve contracts (after 02) | done | 2026-12-07 | Developer read the step-01 config and the contracts; `human-reviewed` on PRs #2 and #5 |
| Days 2–3 | Register test iPhones (UDIDs) for development builds, or set up TestFlight internal testing | todo | | iPhone and Android phone available (models/OS not recorded yet); UDID registration needs Apple enrollment approved |
| Days 2–3 | Human review of engine deadline, timer and pause code (03a) | todo | 2026-12-07 | Ready on stream/inc1-03a-engine @ 3ccacb1: deadlines.ts, transitions.ts, step.ts (pause/resume/END), display.ts and tests step.sprint/countdown/versus/pause, deadlines, display, step.props |
| Day 4 | 10-minute on-device smoke test (Sprint on a phone); review session store and timer code | todo | | |
| Day 5 | 10-minute smoke test (all three modes) | todo | | |
| Day 6 | 10-minute smoke test; the child plays (playtest round 1, §14.4) | todo | | |
| Day 7 | 10-minute smoke test; parent sign-off of v0.1 | todo | | |
| Day 8 | Start the Google Play closed test (12 testers for 14 days at last check; verify the current rule) | todo | | |
| Days 8–14 | Daily smoke test; parent sign-off of v0.2 | todo | | |
| Days 15–25 | Daily smoke test; review native modules (diagnostics, frame rate); dim-room review of Lantern Hour; sign-off of v0.3 | todo | | |
| Days 26–40 | Daily smoke test; playtest round 2; device matrix; drain test; store accounts, listings and submission | todo | | |

## Smoke-test log

| Date | Build (profile, version) | Device | Result | Issues |
| --- | --- | --- | --- | --- |

## Scope slips and deferrals

| Date | Item | From | To | Reason |
| --- | --- | --- | --- | --- |
| 2026-12-06 | Apple Developer and Google Play account setup | Day 1 | Before real-iPhone testing / day 8 closed test (latest Increment 4) | Developer's decision: Apple blocked on identity verification; not needed for steps 01–03. Interim: iOS Simulator and Android dev builds |

## Open contract change requests

| Date | Requested by | Contract | Change | Status |
| --- | --- | --- | --- | --- |

## Log (newest first)

- 2026-12-07 Step 03z integration (in progress) on `integrate/inc1-03z`: 03d merged with the real repositories, startup order, placeholders removed, contracts v3 (C11 doc only). Local CI green; waiting on PR, human review and the dev-build walkthrough.
- 2026-12-07 Step 02 done: contracts C1–C11 v1 merged as PR #5 (27085ae). Developer reviewed the step-01 config and the contracts. Nickname case folding stays ASCII-only for v1 (developer decision).
- 2026-12-06 Step 02 contracts (in progress) on `contracts/day1`: C1–C11 v1, migration 0001 (drizzle file 0000_init.sql), fakes, repository contract suite, SQL schema test; `check:contracts` diff-context fix. Local CI green; waiting on PR and human review.
- 2026-12-06 Step 01 PR #2 merged to `main` at e49e5bd; branch protection on. Only the first Android EAS dev build remains.
- 2026-12-06 Step 01 bootstrap (in progress) on `bootstrap/p0`: scaffold, hardened config, lint rules, Jest projects, route stubs, CI check scripts and workflows. Local CI green; waiting on push, PR and the first EAS build.
- 2026-12-06 Apple Developer Program: individual enrollment submitted; blocked on identity verification.
- 2026-12-06 Step 00 preflight (in progress). Client confirmed the §1.2 assumptions (A2, A4, A7, A13, A15), the running score (A3) and the NPC presets as specified (§16.2 Q1, Q3, Q4). Expo account and org ready with MFA; GitHub private repo created; no long-lived tokens on the dev machine. Open: Node 25 → 24.3+/26+, npm → 11.10+ (before 01's first install), Apple enrollment, MFA on Apple/GitHub/Google, Play Console account and type, contract approval.
- (kit) Kit unpacked. Start with `/inc1-00-preflight-human-checklist`.
