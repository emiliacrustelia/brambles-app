# Progress

Every step command updates this file when it finishes; `/next` reads it to tell you what to run. Statuses: `todo`, `in progress`, `done`, `blocked`, `skipped`. Keep entries short.

## Current

- Increment: 1 (v0.1)
- Day: 7
- Next command: finish `/inc1-07-release-v0.1`: device check 21 (airplane mode) and the parent sign-off (`docs/SIGNOFF-v0.1.md`) on preview build 31be8491, then tag `v0.1.0`

## Steps

| Step | Command | Increment / day | Depends on | Status | Date | Branch / commit | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 00 | `/inc1-00-preflight-human-checklist` | Inc 1 · day 1 | — | in progress | 2026-12-06 | main @ 7df0bfb | Toolchain: Node v26.14.0, npm 11.21.3 (updated from v25.2.1 / 11.6.2), git 2.54.0, repo OK, EAS CLI not installed (01 picks a version), Xcode 27.2 present, Android Studio absent (optional). Apple enrollment blocked on verification. Pending: MFA on Apple/GitHub/Google, Play Console account, contract approval. |
| 01 | `/inc1-01-bootstrap-p0` | Inc 1 · day 1 | 00 started | done | 2026-12-06 | main @ e49e5bd (PR #2) | PR #2 merged at e49e5bd; branch protection on `main` (9 required CI checks, PRs required, enforce admins). First Android EAS development build b681df5f-514a-4cc5-9062-aa17070b1d57 finished 2026-12-07 under @emilia.inmotion/mathfacts (project link and `EAS_NO_VCS=1` in PR from `chore/eas-link`: the repo's SHA-256 commit hashes are rejected by EAS). expo doctor: expo-asset peer added on that branch; expo 58.1.1, expo-file-system 58.0.16, expo-router 58.0.34 patches wait for the 7-day cooldown (2026-12-09). Dev build installed on the Android phone (Pixel 11 Pro, Android 17) 2026-12-07 and used for the step-04 smoke test; no permission prompts (closes step 01). Local `npm run ci` green (113 tests); `npm ci` clean with ignore-scripts; permission check passes development/preview/production prebuilds. iOS dev build waits on Apple enrollment (Simulator meanwhile). Versions vs §6.2: zustand 5.1.0 (not 5.0.16), drizzle-orm 0.45.4, ESLint 9.39.5 (Expo config doesn't support 10), TypeScript 6.0.3, eas-cli 27.11.0, setup-node v7.1.0. Migrations: scripts/gen-migrations.mjs (no babel-plugin-inline-import). better-sqlite3 13 ships prebuilt binaries: no rebuild needed in CI. Extra blocked Android permissions: READ/WRITE_EXTERNAL_STORAGE (expo-file-system), MODIFY_AUDIO_SETTINGS (expo-audio; verify playback in i3-02), SYSTEM_ALERT_WINDOW outside development. App ID placeholder com.example.mathfacts until §16.2 Q9. |
| 02 | `/inc1-02-contracts` | Inc 1 · day 1 | 01 | done | 2026-12-07 | main @ 27085ae (PR #5) | C1–C11 v1, migration 0001, test fakes and the shared repository contract suite; local `npm run ci` green. Also fixes `check:contracts` (diff context too small to see changelog rows). Merged with `human-reviewed`. |
| 03 | `/inc1-03-streams-launch` | Inc 1 · days 2–3 | 02 merged | done | 2026-12-07 | main @ 2b3d613 | Option A: four background subagents in worktrees under `.claude/worktrees/`, started 09:14 EST; preconditions checked (`npm run ci` green on main) |
| 03a | `/inc1-03a-engine` | Inc 1 · days 2–3 | 02 | done | 2026-12-07 | main @ e61e13a (PR #10) | rng, facts, bag, scoring, config, game/{rules,transitions,deadlines,step,selectors,display}; 207 engine tests (fast-check, 4 byte-for-byte replay fixtures), src/engine lines 100%. Implements C1 v2 (CR1: `view(state, now, wallNow?)`, `overCap`; one shared pause helper with RESUME). 13 plan-silent choices listed in PR #10, accepted with `human-reviewed`. Versus default NPC throws until 04 |
| 03b | `/inc1-03b-persistence` | Inc 1 · days 2–3 | 02 | done | 2026-12-07 | main @ a7dd483 (PR #11) | SqlDriver port, serial write queue, repos, Q1–Q10 (Q7–Q10 early: the C5 contract suite needs them); exclusive transactions; `client.ts` tests (13). test:sql 69. Device: expo-sqlite reports SQLite 3.53 (emulator). To verify in 06: exclusive-transaction behaviour under contention on a device |
| 03c | `/inc1-03c-ui-keypad-theme` | Inc 1 · days 2–3 | 02 | done | 2026-12-07 | main @ 2c3eb99 (PR #12) | Theme plumbing, 8 primitives, all Sunny Squares variants (no slip), keypad, game components, `usePlayClock`, static play preview. Review fix: Countdown bar no longer jumps once a second. Contrast passes in all four themes (Sunny Squares timer 3.04 vs PLAN's 1.67). Leader chevron lives in Scoreboard (`OpponentBadgeProps` has no leader field) |
| 03d | `/inc1-03d-gate-profiles-setup` | Inc 1 · days 2–3 | 02 | done | 2026-12-07 | main @ f00fcee (PR #14, with 03z) | Gate + step-up, cooldown persisted and clock-back safe, keypad disabled until the cooldown loads, guard tests, `expo-crypto` seeds and challenges, Welcome, picker, dashboard, profile forms, setup (focus `off`), child home. Merged with the integration (not alone: its app code ran on test fakes). Open: profile colour palette needs designer confirmation; picker doesn't save `last_profile_id` when it skips to the only child |
| 03z | `/inc1-03z-streams-merge` | Inc 1 · end of day 3 | 03a–03d | done | 2026-12-07 | main @ f00fcee (PR #14) | Contracts v2 (C1, PR #9 e3a6d84) and v3 (C11, in #14). Merged #10, #11, #12, then #14 (03d + integration: real repositories via ServicesProvider, startup order with safe mode, placeholders removed, child ThemeProvider, one timing helper, Reanimated Jest setup). Pre-merge review by test-and-security-reviewer; findings fixed on the stream branches or in #14. Fresh clone `npm ci` + `npm run ci` green (576 tests, 69 SQL, 106 script). Worktrees removed. No native change, so no new dev build. Flow checked on the Android 17 emulator: Welcome → gate (wrong/correct/cancel, locked parent links) → add child → setup → card → child home → play preview. Physical phone check pending |
| 04 | `/inc1-04-npc-play-loop` | Inc 1 · day 4 | 03z | done | 2026-12-07 | main @ 7d38577 (PR #19 527cb27, PR #20 7d38577) | NPC (#19, engine-dev subagent): Φ/Φ⁻¹ to 1e-12; §5.3 μ easy/medium 1.249390, hard 0.632842, custom μ − ln A −0.153745; 2,000-game means 119.0 / 194.1 / 442.7 (plan 119 / 194 / 443); suite ≈ 3.9 s; engine coverage 100%; real NPC is the reducer default; nightly `npc-montecarlo` job (random seed). Custom-grid skip/accuracy bounds ±1.2 pp instead of §5.5's ±0.5 pp (developer decision: ±0.5 pp at N = 50,000 would fail ~40% of random-seed runs); presets keep ±0.5 pp. Play loop (#20): platform adapters, SessionStore + effect runner (one wake-up timer, haptics for correct/time-up only), engine-driven play screen, theme resolved at start (A35), results stub (points only); display-test 1 ms clamp flake fixed. 608 + 69 SQL tests locally. Device: emulator and Pixel 11 Pro smoke test passed (see log). `human-reviewed` on #19 and #20 |
| 05 | `/inc1-05-results-history-modes` | Inc 1 · day 5 | 04 | done | 2026-12-08 | main @ 4de3660 (PR #22 1a52c5f, PR #23 4de3660) | Results and history (#22, ui-dev subagent): results screen (points with U+2212, badge for every `record_state`, Versus line, ✓/↷/✕ with "n ran out", accuracy or "—", slowest 10, skipped-or-wrong list, negative-score note once, Play again/Done or Back only from history, empty states); history tabs over Q6; child home Progress button and abandoned notice. Loss line "Computer got more points this time" (§10.2) rather than §8.2's "Computer won". Emulator found best scores printed with a hyphen; fixed with a test. Modes (#23): Versus scoreboard (leader as accent pill + chevron, ≥ 4.73:1 in every theme; cross-fading scores), abandoned notice from the play screen, Countdown/Versus scripted sessions through the store. 827 + 69 SQL tests locally. No slip: history and slowest-10 shipped. Smoke test passed on Pixel 11 Pro. `human-reviewed` on #23 |
| 06 | `/inc1-06-device-hardening` | Inc 1 · day 6 | 05 | done | 2026-12-09 | main @ 5a59396 (PR #25 94b92a8, #26 33d4d2e, #27 6328fcf, #28 4d64e43, #29 1cd4daa, #31 5a59396) | Timer display counts from the view's clock reading (`asOf`), with a 10-minute fake-clock long-run test (readout every 100 ms, bar every second, ≤ 2 app timers, no setInterval) (#25). Versus scoreboard on its own row so the timer bar keeps the full width (#26). `docs/DEVICE-TESTS.md` (21 rows) and `docs/PLAYTEST-1.md` (#27, results in #29). Large text: segmented options stack and result counts wrap above font scale 1.3; plain heart glyph (#28). Android (Pixel 11 Pro, Android 17, dev build): rows 1–14, 16–18, 20 pass; row 8 fixed by #28 (emulator); row 14 checks game time under A4 (kept by the developer), not a stopwatch; row 15 and iOS deferred; row 21 passed on the dev build. 846 + 69 SQL tests locally. `human-reviewed` on #25 and #26. Expo patches expo 58.1.1, expo-file-system 58.0.16, expo-router 58.0.34 after the 7-day window (#31; newer 58.1.2 etc. still inside the window). Row 21 on a preview build and the built-artifact permission check moved to step 07 (developer, 2026-12-09) |
| 07 | `/inc1-07-release-v0.1` | Inc 1 · day 7 | 06 | in progress | 2026-12-09 | main @ 9db25d7 (PR #33 e7cb16e, #34 9db25d7) | Triage with the developer: fix ✓/Skip visibility, larger correct answer, rounded leader pill (#33); operator legibility, slower-after-a-miss and hidden computer score to Increment 2. Release review of main (a8aba8b, test-and-security-reviewer): merge, no blockers; engine coverage 100%; audits and signatures clean. `check-permissions --apk` reads the built APK's merged manifest with aapt2 (#34). Preview build a6cdc456 (from e7cb16e) carried `WAKE_LOCK` (library manifest merge, likely Media3 via expo-audio): blocked outside development in #34 (`human-reviewed`); AndroidX ProfileInstallReceiver (DUMP-guarded) allowed by developer decision. Preview build 31be8491 (from 9db25d7): permissions `VIBRATE` + AndroidX dynamic-receiver only, not debuggable, no cleartext; `check-permissions --apk` OK. `docs/RELEASE-NOTES.md`, `docs/SIGNOFF-v0.1.md`. 851 + 69 SQL + 111 script tests. iOS build deferred (Apple enrollment). Left: check 21 and sign-off on the phone, tag `v0.1.0` |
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
| Day 1 | Phishing-resistant MFA (passkeys or security keys) on Expo, GitHub, Apple and Google accounts | in progress | 2026-12-07 | Expo done; GitHub done (developer confirmed 2026-12-07); Apple when enrollment is resolved; Google when the Play account is created; registrar when there is a domain |
| Day 1 | Contract approved | skipped | 2026-12-07 | Not needed: no client contract is required (decided 2026-12-07) |
| Day 1 | Private GitHub repository created; branch protection on `main` requiring the CI checks (after 01) | done | 2026-12-06 | Repo created; branch protection on `main`: 9 required CI checks, PRs required, enforce admins |
| Day 1 | Review `.npmrc`, CI workflow and `app.config.ts` permissions (after 01); approve contracts (after 02) | done | 2026-12-07 | Developer read the step-01 config and the contracts; `human-reviewed` on PRs #2 and #5 |
| Days 2–3 | Register test iPhones (UDIDs) for development builds, or set up TestFlight internal testing | todo | | iPhone and Android phone available (models/OS not recorded yet); UDID registration needs Apple enrollment approved |
| Days 2–3 | Human review of engine deadline, timer and pause code (03a) | done | 2026-12-07 | `human-reviewed` on #9, #10, #12, #14 |
| Day 4 | 10-minute on-device smoke test (Sprint on a phone); review session store and timer code | done | 2026-12-07 | Core block passed on Pixel 11 Pro; `human-reviewed` on #19 and #20 |
| Day 5 | 10-minute smoke test (all three modes) | done | 2026-12-08 | Core, every rotating block and the step-05 extras (18 checks) passed on Pixel 11 Pro |
| Day 6 | 10-minute smoke test; the child plays (playtest round 1, §14.4) | done | 2026-12-08 | Device checklist rows 1–21 run by the developer on Pixel 11 Pro (stands in for the smoke test); playtest round 1 with one child aged 6–7, run by the parent; `docs/PLAYTEST-1.md` reviewed by the parent 2026-12-08. Human review of timer fixes: `human-reviewed` on #25 and #26 |
| Day 7 | 10-minute smoke test; parent sign-off of v0.1 | in progress | 2026-12-09 | Preview build 31be8491 ready (Android); waiting for the phone: airplane-mode check 21 and `docs/SIGNOFF-v0.1.md` |
| Day 8 | Start the Google Play closed test (12 testers for 14 days at last check; verify the current rule) | todo | | |
| Days 8–14 | Daily smoke test; parent sign-off of v0.2 | todo | | |
| Days 15–25 | Daily smoke test; review native modules (diagnostics, frame rate); dim-room review of Lantern Hour; sign-off of v0.3 | todo | | |
| Days 26–40 | Daily smoke test; playtest round 2; device matrix; drain test; store accounts, listings and submission | todo | | |

## Smoke-test log

| Date | Build (profile, version) | Device | Result | Issues |
| --- | --- | --- | --- | --- |
| 2026-12-07 | development b681df5f, JS at main 7d38577 (Metro over USB) | Pixel 11 Pro, Android 17 | pass | None. Core block 1–6 verified by the developer; DB: game 5 completed, score 193 = SUM of 68 attempts, 23.2 s paused, game time 4:00; killed game abandoned as `killed`. Results screen is the step-04 stub (badge, counts, accuracy arrive in 05) |
| 2026-12-08 | development b681df5f, JS at main 4de3660 (Metro over USB) | Pixel 11 Pro, Android 17 | pass | None. Developer ran 18 checks: core 1–6, all rotating blocks (Countdown, Versus, gate cooldown survives a kill, duplicate nickname refused, shade pauses), and step-05 extras (Countdown and Versus to results, record badges with "−", negative-score note once, Play again/Done, history tabs with Back only, abandoned notice) |
| 2026-12-08 | development b681df5f, JS at main 6328fcf and fix/06-font-scale (Metro over USB) | Pixel 11 Pro, Android 17 | pass | Step-06 device checklist (`docs/DEVICE-TESTS.md`) rows 1–21 instead of the usual smoke blocks; row 8 found clipped words at font scale 2.0 (emulator), fixed in #28; playtest round 1 played the same day |

## Scope slips and deferrals

| Date | Item | From | To | Reason |
| --- | --- | --- | --- | --- |
| 2026-12-06 | Apple Developer and Google Play account setup | Day 1 | Before real-iPhone testing / day 8 closed test (latest Increment 4) | Developer's decision: Apple blocked on identity verification; not needed for steps 01–03. Interim: iOS Simulator and Android dev builds |
| 2026-12-07 | 03d merged together with the integration (PR #14) instead of its own PR | 03z step 3 | 03z step 4 | Pre-merge review blocker: 03d app code used the in-memory test fakes |
| 2026-12-07 | `startCard` records the default theme id, not the resolved/frozen theme (A35) | 03d | 04 | Step 04 owns the session start (closed in step 04: `startSession` resolves the profile's theme once and records it) |
| 2026-12-07 | Check `WAKE_LOCK` and `CHANGE_WIFI_MULTICAST_STATE` in a preview/production build (both present in the dev APK; multicast is likely the dev client's LAN discovery) | 01 | 06 / A44 build verification | The prebuild check can't see Gradle-merged library permissions |
| 2026-12-07 | Once-per-minute screen-reader time announcement in Sprint and Versus (§10.1); problems and feedback are announced | 04 | i3-03 accessibility | Needs its own timer design within the one-display-timeout rule (A33) |
| 2026-12-08 | Versus header: the scoreboard narrows the game timer bar to about 130 px (m:ss stays visible) | 05 | 06 | Layout follow-up found on the emulator (closed in step 06: #26) |
| 2026-12-08 | All iOS device checks (DEVICE-TESTS rows 1–21, iOS column; row 19 iOS-only) | 06 | First iOS build (Apple enrollment) | Developer approved 2026-12-08: Apple enrollment blocked; no iPhone build yet |
| 2026-12-08 | DEVICE-TESTS row 15: key response on a low-end Android phone | 06 | i4-04 device matrix | Developer approved 2026-12-08: only one phone (Pixel 11 Pro), no lag seen there |
| 2026-12-08 | DEVICE-TESTS row 21 (airplane mode) and the merged-permission check on a preview build | 06 | 07 (offline check and artifact permission check on the v0.1 preview build) | Dev build passed, but Metro reaches it over USB. Developer moved it to step 07 on 2026-12-09 so one preview build, after the step-07 fixes, covers both |
| 2026-12-08 | Versus leader pill sometimes renders with square corners (any font size; same code is rounded in other games) | 06 | 07 | Runtime quirk seen on the Pixel (fixed in #33: scoreboard sides `collapsable={false}`; confirm on the preview build) |
| 2026-12-08 | Playtest findings: ✓/Skip discoverability (S2), more prominent correct answer (S3), slower after a miss (S3), + / × and − / ÷ confusion (S2), optional hidden computer score in Versus (S2, client decision) | 06 | Increment 2 planning (`/inc2-00-kickoff`) | `docs/PLAYTEST-1.md`; none blocks v0.1 |

| 2026-12-09 | Playtest triage: operator legibility (+ vs ×, − vs ÷, finding 6); slower right after a miss (finding 4); option to hide the computer's score in Versus (finding 7) | 07 | Increment 2 (finding 4 → i2-01 adaptive practice; finding 7 → client decision at i2-00) | Developer's triage on 2026-12-09; findings 1 and 2 fixed in #33 |
| 2026-12-09 | Release-review follow-ups: add `app.config.ts` to the `human-reviewed` paths; `check:contracts` is a no-op on `main` (compares with origin/main); `@expo/dom-webview` and `expo-updates-interface` are autolinked (allowlisted, unused); the prebuild permission check reads whatever `android/`/`ios/` exist locally (stale folders pass) | 07 | Increment 2 kickoff | Non-blocking findings; the built-APK check (#34) now covers the release artifact |
| 2026-12-09 | Playback without `WAKE_LOCK` (blocked outside development in #34) | 07 | i3-02 sound | expo-audio / Media3 may want it for background playback, which the app doesn't use |

## Open contract change requests

| Date | Requested by | Contract | Change | Status |
| --- | --- | --- | --- | --- |

## Log (newest first)

- 2026-12-09 Step 07 (in progress): triage done; #33 (✓/Skip, larger answer, leader pill, e7cb16e) and #34 (built-APK permission check, `WAKE_LOCK` blocked, 9db25d7, `human-reviewed`) merged. Release review: merge, no blockers. Preview builds a6cdc456 (failed the APK check on `WAKE_LOCK`) and 31be8491 (passes). Release notes and sign-off sheet written. Waiting for the phone: check 21 and the parent sign-off, then tag `v0.1.0`.
- 2026-12-09 Step 06 done: Expo patches merged (#31, 5a59396; expo 58.1.1, expo-file-system 58.0.16, expo-router 58.0.34). Device-test row 21 and the `WAKE_LOCK` / `CHANGE_WIFI_MULTICAST_STATE` check move to step 07's preview build (developer approved). Next: `/inc1-07-release-v0.1`.
- 2026-12-08 Step 06 (in progress): #25 (timer `asOf`, long-run test, 94b92a8) and #26 (Versus row, 33d4d2e) merged with `human-reviewed`; #27 (checklist and playtest template), #28 (large text, 4d64e43) and #29 (device results and playtest findings, 1cd4daa) merged. Android checklist complete except row 21 on a preview build; iOS and row 15 deferred (developer approved). Playtest round 1 done and reviewed by the parent. A4 kept; row 14 now checks game time. Next: Expo patches after the cooldown (2026-12-09 15:48 UTC), preview build, row 21.
- 2026-12-08 Step 05 done: #22 (results and history, 1a52c5f) and #23 (modes, 4de3660, `human-reviewed`) merged. Day-5 smoke test (18 checks) passed on a Pixel 11 Pro. Follow-up: Versus timer-bar width (06). C11 already documents `from=history` (integration-owner checked; no contract change).
- 2026-12-07 Step 04 done: #19 (NPC, 527cb27) and #20 (play loop, 7d38577) merged with `human-reviewed`. Day-4 smoke test passed on a Pixel 11 Pro (dev build over USB); step 01 closed. NPC custom-grid bounds widened to ±1.2 pp (developer decision). Improvement ideas deferred to a separate session.
- 2026-12-07 Step 04 (in progress): NPC stream done on `stream/04-npc`; session store, platform adapters and play screen on `stream/04-play-loop`; emulator Sprint verified end to end. Waiting on PRs, the nightly NPC job and the phone smoke test.
- 2026-12-07 MFA on GitHub confirmed by the developer; Apple, Google and the registrar remain.
- 2026-12-07 Day-1 checkpoint "Contract approved" skipped: no client contract is necessary for this project.
- 2026-12-07 Step 03z done: contracts v2 (#9) and v3; streams merged as #10, #11, #12 and #14 (03d + integration) at f00fcee. Dependabot PRs #3 and #4 closed (versions past Expo SDK 58 / unsupported majors); ignore rules added in #13 (92762a6). Fresh-clone CI green; emulator walkthrough of the parent flow done.
- 2026-12-07 Step 02 done: contracts C1–C11 v1 merged as PR #5 (27085ae). Developer reviewed the step-01 config and the contracts. Nickname case folding stays ASCII-only for v1 (developer decision).
- 2026-12-06 Step 02 contracts (in progress) on `contracts/day1`: C1–C11 v1, migration 0001 (drizzle file 0000_init.sql), fakes, repository contract suite, SQL schema test; `check:contracts` diff-context fix. Local CI green; waiting on PR and human review.
- 2026-12-06 Step 01 PR #2 merged to `main` at e49e5bd; branch protection on. Only the first Android EAS dev build remains.
- 2026-12-06 Step 01 bootstrap (in progress) on `bootstrap/p0`: scaffold, hardened config, lint rules, Jest projects, route stubs, CI check scripts and workflows. Local CI green; waiting on push, PR and the first EAS build.
- 2026-12-06 Apple Developer Program: individual enrollment submitted; blocked on identity verification.
- 2026-12-06 Step 00 preflight (in progress). Client confirmed the §1.2 assumptions (A2, A4, A7, A13, A15), the running score (A3) and the NPC presets as specified (§16.2 Q1, Q3, Q4). Expo account and org ready with MFA; GitHub private repo created; no long-lived tokens on the dev machine. Open: Node 25 → 24.3+/26+, npm → 11.10+ (before 01's first install), Apple enrollment, MFA on Apple/GitHub/Google, Play Console account and type, contract approval.
- (kit) Kit unpacked. Start with `/inc1-00-preflight-human-checklist`.
