---
name: inc2-04-custom-npc
description: Increment 2, stream 4 (parallel). The Versus Custom opponent in game setup - accuracy, skip rate and average-time steppers with the derived slowest time and plain description - validated and keyed exactly as the plan's config key.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i2-04 · Custom NPC (Increment 2)

Run as **ui-dev** (own worktree; `npm ci`; branch `stream/i2-04-custom-npc`), or in a session `claude --worktree i2-04-custom-npc`.

## Goal

A parent can pick a Custom opponent for Versus and the game plays against exactly those parameters, with records compared only within the same custom values.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §1.2 S18, A10, A12; §5.1 (Custom row), §5.3 (custom calibration and scale invariance), §2.6 (custom formatting in `configKey`), §8.2 Game setup "Versus".

## Inputs and dependencies

- v0.1 merged (the NPC model already supports custom parameters and the Monte Carlo custom grid passed on day 4; confirm).

## Files to create

- Setup screen: Opponent control gains **Custom**, showing three steppers: accuracy 0–100% (5% steps), skip 0–100% (5% steps), average 1–10 s (0.5 s steps), the derived "slowest: <4 × average> s" line and a plain description in the same style as the presets.
- Validation through `validateConfig`; the card's config key uses `custom:acc=…,skip=…,avg=<one decimal>` exactly as §2.6.
- Results and history show "Computer" (or the theme's opponent name) with a short "custom" note where the setup is described.

## Contracts to honour

C1 `NpcConfig` and `GameConfig`; `configKey` formatting unchanged.

## Tests to write

- Setup validation at every edge and step; config key formatting (`avg=2.5`, `avg=10.0`); two custom setups with different values produce different cards and separate records; identical values reuse the card.
- If not already present: custom calibration scale invariance (μ − ln A constant) and the custom grid in the Monte Carlo suite.

## Acceptance criteria

- `npm run ci` green; on a phone, a Custom Versus game plays and its record compares only with the same custom values.

## Do not

- Change preset parameters or the NPC sampler.

## Report back and update progress

Branch and SHA, changes, tests, change requests. Update PROGRESS.md i2-04 (or include the row text in your report).

Notes from the user: $ARGUMENTS
