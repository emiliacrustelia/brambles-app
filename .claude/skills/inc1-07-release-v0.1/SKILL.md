---
name: inc1-07-release-v0.1
description: Increment 1, day 7. Triage and fix, run the full review, build preview binaries for both platforms, verify permissions on the built artifacts, tag v0.1.0 and prepare the parent sign-off.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# 07 · Fixes, final builds, v0.1 sign-off (Increment 1, day 7)

## Goal

A signed-off v0.1 on the family's phones: Sprint, Countdown and Versus (Easy, Medium, Hard), full scoring with pause and the pause cap, records, the keypad, Sunny Squares, the hardened parental gate, profiles, setup and saved cards, results (points, record badge, counts, accuracy, slowest 10, misses), history list, haptics, and the P0 security controls.

## Read first

- `docs/PROGRESS.md` (open issues, slips), `docs/DEVICE-TESTS.md`, `docs/PLAYTEST-1.md`.
- PLAN §6.12 (EAS profiles, permission allowlist on built artifacts), §11.5, §13.8 "Manifest and Info.plist allowlist" bullet, §15 P0–P2 acceptance criteria (as adapted by this increment's scope).

## Inputs and dependencies

- Step 06 done.

## Do

1. **Triage** the open list with the human: must-fix for v0.1, or deferred to Increment 2 with a reason (record in "Scope slips").
2. **Fix** must-fix items with regression tests (branches `fix/07-<topic>`).
3. **Full review:** run the **test-and-security-reviewer** on `main`; fix blockers. Confirm: no network APIs, no new dependencies since day 1 without approval, `npm audit signatures` and the audit job clean, contracts unchanged or changelogged, `src/engine` coverage ≥ 95%.
4. **Build** with the human's approval: `eas build --profile preview --platform all` (internal distribution). Delegate to the **release-engineer**.
5. **Verify the built artifacts** against the permission allowlist (A38): run `scripts/check-permissions.mjs` on the downloaded APK/AAB (aapt2 or bundletool) and on the IPA's `Info.plist` and entitlements; extend the script with artifact mode if it does not have it yet (with fixture tests). Confirm no `INTERNET` permission in the preview build.
6. **Offline check:** on an Android phone in airplane mode, run the first-run flow and one game of each mode on the preview build.
7. **Tag and notes:** set the app version to 0.1.0, write `docs/RELEASE-NOTES.md` (what is in v0.1, known issues, deferred items), tag `v0.1.0` (push asks).
8. **Sign-off sheet** `docs/SIGNOFF-v0.1.md`: the Increment 1 scope as a checklist for the parent to tick on a phone, plus the slips and the plan for Increment 2.

## Contracts to honour

All contracts as of the latest changelog version; migration 0001 unchanged since day 1 (no data-losing migration).

## Tests to write

Regression tests for each fix; artifact-mode fixture tests for the permission check if added.

## Acceptance criteria

- CI green on `main` at the tag; reviewer verdict "merge" with no blockers.
- Preview builds installed on the family's iPhone and Android phone; permission check passes on both artifacts; the airplane-mode run passes.
- `docs/RELEASE-NOTES.md` and `docs/SIGNOFF-v0.1.md` written; tag `v0.1.0` exists.

## Do not

- Ship with a failing check, an unreviewed timer/pause change, or a permission outside the allowlist.
- Submit to any store (`eas submit` is Increment 4).

## Human checkpoint

Smoke test on the preview build; **parent sign-off of v0.1** (ticks `docs/SIGNOFF-v0.1.md`). Human tasks for Increment 2: invite Google Play closed testers (the closed test starts in Increment 2).

## Report back and update progress

Build IDs, artifact check output, reviewer summary, deferred items, sign-off status. Update PROGRESS.md: step 07 `done`, Increment 1 complete, "Current" set to Increment 2. Next: `/inc2-00-kickoff`.

Notes from the user: $ARGUMENTS
