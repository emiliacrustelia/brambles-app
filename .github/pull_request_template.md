## What changed

<!-- One or two sentences. Link the step (e.g. /inc1-03a-engine) and plan sections. -->

## Human review (CLAUDE.md rule 8)

- [ ] This PR touches timers, pause/resume, deadlines, the session effect runner, `src/platform/**`, `src/ui/game/**`, `src/features/play/**`, `app/play/**`, native modules or config plugins. **If so, a person reviewed it and added the `human-reviewed` label.**

## Definition of done

- [ ] Acceptance criteria of the step are met.
- [ ] `npm run ci` passes locally; CI is green.
- [ ] Tests come with the code (engine modules have sibling tests; SQL changes have better-sqlite3 tests; timers use the fake clock).
- [ ] No new dependency, permission or contract change without approval (allowlists, `npm run check:permissions`, `docs/CONTRACTS.md` changelog).
- [ ] Offline by construction: no network APIs, no data-sending SDKs, no `console.*`, no child data in logs or errors.
- [ ] `docs/PROGRESS.md` updated.
