# Progress

Every step command updates this file when it finishes; `/next` reads it to tell you what to run. Statuses: `todo`, `in progress`, `done`, `blocked`, `skipped`. Keep entries short.

## Current

- Increment: 1 (v0.1)
- Day: 1
- Next command: `/00-preflight-human-checklist`

## Steps

| Step | Command | Increment / day | Depends on | Status | Date | Branch / commit | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 00 | `/00-preflight-human-checklist` | Inc 1 · day 1 | — | todo | | | |
| 01 | `/01-bootstrap-p0` | Inc 1 · day 1 | 00 started | todo | | | |
| 02 | `/02-contracts` | Inc 1 · day 1 | 01 | todo | | | |
| 03 | `/03-streams-launch` | Inc 1 · days 2–3 | 02 merged | todo | | | Launches 03a–03d (or run them in four worktree sessions) |
| 03a | `/03a-engine` | Inc 1 · days 2–3 | 02 | todo | | | |
| 03b | `/03b-persistence` | Inc 1 · days 2–3 | 02 | todo | | | |
| 03c | `/03c-ui-keypad-theme` | Inc 1 · days 2–3 | 02 | todo | | | |
| 03d | `/03d-gate-profiles-setup` | Inc 1 · days 2–3 | 02 | todo | | | |
| 03z | `/03z-streams-merge` | Inc 1 · end of day 3 | 03a–03d | todo | | | |
| 04 | `/04-npc-play-loop` | Inc 1 · day 4 | 03z | todo | | | |
| 05 | `/05-results-history-modes` | Inc 1 · day 5 | 04 | todo | | | |
| 06 | `/06-device-hardening` | Inc 1 · day 6 | 05 | todo | | | |
| 07 | `/07-release-v0.1` | Inc 1 · day 7 | 06 | todo | | | |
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
| Day 1 | Apple Developer Program enrollment submitted (approval can take a day or two) | todo | | |
| Day 1 | Phishing-resistant MFA (passkeys or security keys) on Expo, GitHub, Apple and Google accounts | todo | | |
| Day 1 | Contract approved | todo | | |
| Day 1 | Private GitHub repository created; branch protection on `main` requiring the CI checks (after 01) | todo | | |
| Day 1 | Review `.npmrc`, CI workflow and `app.config.ts` permissions (after 01); approve contracts (after 02) | todo | | |
| Days 2–3 | Register test iPhones (UDIDs) for development builds, or set up TestFlight internal testing | todo | | |
| Days 2–3 | Human review of engine deadline, timer and pause code (03a) | todo | | |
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

## Open contract change requests

| Date | Requested by | Contract | Change | Status |
| --- | --- | --- | --- | --- |

## Log (newest first)

- (kit) Kit unpacked. Start with `/00-preflight-human-checklist`.
