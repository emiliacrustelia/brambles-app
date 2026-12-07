---
name: inc1-03z-streams-merge
description: Increment 1, end of day 3. Reviews and merges the four stream branches (03a-03d) into main through pull requests, in dependency order, with the integration-owner resolving conflicts and the test-and-security-reviewer checking each branch; replaces fakes with the real repositories and leaves main green.
argument-hint: "[optional: branch names if not standard]"
disable-model-invocation: true
---

# 03z · Merge the day 2–3 streams (Increment 1, end of day 3)

## Goal

All four streams on `main`, wired together (real repositories instead of fakes, real primitives instead of placeholders), CI green, worktrees cleaned up, and a development build that shows the parent flow and the static play preview.

## Read first

- `docs/PROGRESS.md` (03a–03d reports, change requests, slips), `docs/CONTRACTS.md`, each stream's report.

## Inputs and dependencies

- 03a, 03b, 03c and 03d are `done` (or the human decides to merge what is ready and move the rest to the slip table).
- Stream branches: `stream/inc1-03a-engine`, `stream/inc1-03b-persistence`, `stream/03c-ui`, `stream/03d-gate` (subagent option) or `worktree-03a-engine`, … (session option). List them with `git branch --list 'stream/*' 'worktree-*'`.

## Do

1. **Contract change requests first.** Delegate any open request to the **integration-owner**; merge its contract PR before the streams.
2. **Review each branch** with the **test-and-security-reviewer** subagent (read-only) against its skill's acceptance criteria. Blockers go back to the owning agent (engine-dev, persistence-dev, ui-dev) to fix on its branch.
3. **Merge in order** 03a → 03b → 03c → 03d, delegating to the **integration-owner**: rebase the branch on `main` (asks), resolve conflicts (keep contracts and plan; `src/i18n/en.ts`, Jest config and `package.json` scripts are the expected conflicts), run `npm ci` and `npm run ci`, push the branch (asks), open a PR (`gh pr create`, asks), wait for CI, confirm the `human-reviewed` label where the policy job requires it (03a always; 03d touches `src/state/`), then merge (`gh pr merge`, asks). Never bypass branch protection.
4. **Integration commit** (own PR): replace the in-memory fakes in app code with the real repositories (fakes stay in `test/fakes/` for tests), swap any placeholder primitives in 03d's screens for 03c's, wire `app/_layout.tsx` startup order (open DB, migrate, sweep in-progress games, load fonts, read last profile; safe-mode screen on failure, §8.2 Startup), and run the shared repository contract suite against the real repositories.
5. **Clean up** worktrees whose branches are merged (`git worktree list`; removal asks). Keep any worktree with unmerged work.
6. **Build** a new development build only if native config changed (it should not have); otherwise reload JS on the existing dev client and walk through: Welcome → gate → add child → setup → card → child home → static play preview.

## Contracts to honour

All of C1–C11 as of the latest changelog version. No stream may have edited a contract file (`npm run check:contracts` proves it).

## Tests to write

Only integration tests that the merge itself needs, for example: the startup sequence calls migrate, then sweep, then reads the last profile; the parent flow creates a profile and a card through the real repositories (component test with the better-sqlite3 harness or the shared fakes).

## Acceptance criteria

- Four stream PRs and the integration PR merged; CI green on `main`; `npm run ci` green locally on a fresh clone with `npm ci`.
- PROGRESS.md: 03a–03d and 03z `done`, with merge SHAs; slips recorded.
- The parent flow works on a phone with the development build.

## Do not

- Merge with a red check, a missing `human-reviewed` label, or a weakened test.
- Resolve a conflict by editing a contract without the integration-owner's changelog entry.
- Start day-4 work here.

## Human checkpoint

Approve each push and merge; review the 03a timer and pause code if not done yet; make sure UDID registration or TestFlight internal is done so day 4 can run on iPhones.

## Report back and update progress

Merged PRs (numbers and SHAs), conflicts and resolutions, reviewer findings and fixes, worktrees removed, device check result. Update PROGRESS.md. Next: `/inc1-04-npc-play-loop`.

Notes from the user: $ARGUMENTS
