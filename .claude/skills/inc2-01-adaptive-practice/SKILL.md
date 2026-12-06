---
name: inc2-01-adaptive-practice
description: Increment 2, stream 1 (parallel with i2-02..i2-05). The adaptive selector of PLAN section 4 (struggle score, buckets, controller, guardrails, cold start), Q9/Q10 and the fact-stats snapshot, the Practice focus control (Gentle default), with unit tests and the simulated-learner Monte Carlo suite.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i2-01 · Adaptive practice (Increment 2)

Run as **engine-dev** (own worktree; `npm ci`; branch `stream/i2-01-adaptive`), or in a session `claude --worktree i2-01-adaptive`.

## Goal

Gentle (the default) and Strong practice focus pick each next fact by need while keeping success near 85% (Gentle) or 80% (Strong), with every guardrail; Off reproduces the Increment 1 shuffle bag exactly.

## Read first (only these ranges; `docs/PLAN-INDEX.md`)

- PLAN §1.2 rows A25–A30; PLAN §4.1–§4.9 in full; §3.2 (bag and RNG streams); §2.6 (config key includes `f=`); §8.2 Game setup "Practice focus"; §14.2 "Adaptive practice" row.
- Contracts: `src/engine/selector.ts` (`Selector`, `FactStatsSnapshot`), `src/db/types.ts` (Q9/Q10 rows), `src/engine/game/types.ts`.

## Inputs and dependencies

- v0.1 merged. Coordinate the shared `last10` SQL builder with i2-02 as decided at kickoff.

## Files to create

- `src/engine/adaptive/params.ts` (the §4.3 default table in one constant), `tiers.ts` (§4.7 tiers and priors; − and ÷ take their family's tier + 1), `factStats.ts` (rows → n, n_right and median exactly as Q8, then E, T with the five-step time pipeline, S, p̂, bucket, level, last seen), `controller.ts` (m clamp 0.25–2; × 0.8 below band, × 1.25 above, 10% drift back), `selector.ts` (forced slots: warm-up, confidence run, due retries and rehearsals; bucket shares; weights; constraints with the relaxation order; coverage floor; pause handling) implementing `Selector` purely.
- `src/db/queries/familiarity.ts`: Q9 (reusing the shared `last10` builder) and Q10 via the `attempt_pace` index.
- Session store: run Q9/Q10 before the countdown and pass the snapshot to `createGame` (§4.8 "Snapshot and replay"); choose the selector by `config.focus`.
- Setup screen: the Practice focus segmented control (Off, Gentle, Strong; default Gentle) with the three plain lines (§4.5), shown to the parent only. Existing Increment 1 cards keep `focus: 'off'` (their config keys and records stay valid); new cards default to Gentle.
- `RULES_VERSION` stays 1 (this is the first selector, not a change to its defaults); any later change to selector defaults bumps it (A29).

## Contracts to honour

C2 exactly (the bag and the adaptive selector share it). Q9/Q10 row types from C5. If the snapshot or `GameView` needs more, file a change request with the integration owner.

## Tests to write

- Every §4.9 unit test: the 399/400 ms floor; after-countdown rows dropped; MAD cut-off at k = 3 with the 0.1 floor; equal thinking time gives equal T for answers 7 and 144; a uniformly slower child gets the same T; λ weights and the α₀ prior at n = 1; unreliable always struggling; n = 0 new, n = 1–2 learning; n, n_right and median equal Q8 on random fixtures; no repeat within 5 and twins 2 apart over random seeds; 3 warm-up picks and 1 after resume; retry exactly 6 later, at most 2 per fact; 3 confidence picks after 2 misses; hard cap per level; controller steps at both band edges; coverage floor; ÷ 0 and unchosen operations never drawn; Off reproduces the §3.2 bag sequence exactly; same seed, snapshot and events give the same picks.
- SQL tests: Q9 gives the same n, n_right and median as Q8 for every cell; Q10 returns the newest 200 right answers.
- Simulated-learner Monte Carlo (§4.9): the four profiles × Off/Gentle/Strong, fixed seeds in CI under 20 s, all six pass criteria; random seeds in the nightly workflow (asks before editing `.github/`).
- Budget: a CI benchmark of 10,000 picks over 663 facts in under 2 s; snapshot build under 150 ms is checked on the low-end Android later (record the device number when measured).

## Acceptance criteria

- `npm run ci` green; `src/engine` coverage ≥ 95%; the simulated-learner suite passes all six criteria.
- On a phone, a Gentle Sprint plays normally; Off still matches v0.1 behaviour; config keys differ per focus.

## Do not

- Change Q8's semantics or the map's raw-median shading (S19); tie the NPC to the child's mix (A11, A29).
- Change plan parameters to make the Monte Carlo pass; report instead.

## Human checkpoint

Review the simulated-learner summary (in-band rates, struggling-fact share). Timer/pause code is not touched; session-store changes need the `human-reviewed` label.

## Report back and update progress

Branch and SHA, modules, test counts, Monte Carlo results table per profile and level, benchmark timing, change requests. Update PROGRESS.md i2-01 (or include the row text in your report if you run as a subagent).

Notes from the user: $ARGUMENTS
