---
name: inc3-06-release-v0.3
description: Increment 3, days 23-25. Merge the remaining Increment 3 streams, full review, preview builds with artifact permission checks, closed-test update, designer screenshot review, tag v0.3.0 and parent sign-off.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i3-06 · Integrate and release v0.3 (Increment 3, days 23–25)

## Goal

v0.3 on the family's phones and in the closed test: all four themes with the picker, sound, accessibility, O1 diagnostics with both native modules, on top of v0.2.

## Read first

- `docs/PROGRESS.md` (i3-01…05), `docs/A11Y-CHECKLIST.md`, `docs/RELEASE-NOTES.md`.

## Inputs and dependencies

- i3-01…i3-05 done (or deferred by the human with a reason).

## Do

1. Merge outstanding streams through the **integration-owner** (rebase, `npm run ci`, PR, CI green, reviewer, `human-reviewed` for native and timer changes, human approves).
2. Integration pass: theme switching on every screen; sound per theme; Diagnostics reachable only through the gate; the frame-rate request visible on Android 11+.
3. Full review with the **test-and-security-reviewer**; fix blockers with regression tests.
4. Build `preview` for both platforms (asks); permission check on both artifacts (no new keys from the native modules); airplane-mode run; upload the store-signed Android bundle to the closed track (asks; never production).
5. Designer review: screenshots of play, results and fact maps in all four themes; record designer decisions on open questions 12–14.
6. Version 0.3.0, release notes, `docs/SIGNOFF-v0.3.md`, tag `v0.3.0` (push asks).

## Contracts to honour

All, at the latest changelog version; still migration 0001 only (diagnostics uses its own `diagnostics.db`).

## Tests to write

Regression tests for fixes; a check that no variant placeholder remains.

## Acceptance criteria

- CI green at the tag; reviewer verdict "merge"; permission checks pass on artifacts; the closed test has run its 14 days or shows the days remaining.
- Parent sign-off of v0.3.

## Do not

- Ship unreviewed native code; push to production.

## Human checkpoint

Smoke tests with theme switching; Lantern Hour dim-room review; designer screenshot review; sign-off.

## Report back and update progress

Merged PRs, build IDs, artifact checks, designer decisions, closed-test status. Update PROGRESS.md (Increment 3 complete; Current → Increment 4). Next: `/inc4-00-kickoff`.

Notes from the user: $ARGUMENTS
