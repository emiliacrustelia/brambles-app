---
name: inc2-06-release-v0.2
description: Increment 2, days 12-14. Finish merging the Increment 2 streams, run the full review, build preview binaries, verify permissions on artifacts, update the closed-test build, tag v0.2.0 and prepare the parent sign-off.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i2-06 · Integrate and release v0.2 (Increment 2, days 12–14)

## Goal

v0.2 on the family's phones and in the Play closed test: fact maps, adaptive practice (Gentle default), charts, custom NPC and JSON export, on top of v0.1.

## Read first

- `docs/PROGRESS.md` (i2-01…05 reports, change requests, slips), `docs/RELEASE-NOTES.md`.

## Inputs and dependencies

- i2-01…i2-05 done (or explicitly deferred by the human).

## Do

1. **Merge** any stream not yet merged through the **integration-owner** (rebase, `npm run ci`, PR, CI green, reviewer check, `human-reviewed` where required, human approves merge).
2. **Integration pass:** results → Fact map action works; child home buttons; setup shows Practice focus (Gentle default) and Custom; Data screen shows export; the theme is still Sunny Squares everywhere.
3. **Full review** with the **test-and-security-reviewer** on `main`; fix blockers with regression tests.
4. **Build** (approve): `eas build --profile preview --platform all`; run the permission check on both artifacts; airplane-mode run on Android.
5. **Closed test:** build the store-signed Android App Bundle (same profile as at kickoff), run the permission check on it, upload it to the closed track (approve; never production); confirm tester count and days remaining.
6. **Release notes and sign-off:** version 0.2.0, update `docs/RELEASE-NOTES.md`, write `docs/SIGNOFF-v0.2.md`, tag `v0.2.0` (push asks).

## Contracts to honour

All, at the latest changelog version; still migration 0001 only.

## Tests to write

Regression tests for every fix; an integration test that a Gentle game, an Off game and a Custom Versus game each produce distinct config keys and records.

## Acceptance criteria

- CI green at the tag; reviewer verdict "merge"; permission check passes on both artifacts; airplane-mode run passes.
- Closed test running with the required testers (record days remaining).
- Parent sign-off of v0.2.

## Do not

- Merge with red checks; push to a production track.

## Human checkpoint

Daily smoke test including the Increment 2 extras (fact map, Gentle game, export); parent sign-off.

## Report back and update progress

Merged PRs, build IDs, artifact checks, closed-test status, deferrals. Update PROGRESS.md (Increment 2 complete; Current → Increment 3). Next: `/inc3-00-kickoff`.

Notes from the user: $ARGUMENTS
