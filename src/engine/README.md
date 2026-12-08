# src/engine

Pure TypeScript game engine (PLAN §2–§5, §6.4). No imports from React, React Native or Expo; time comes only from the injected clock, randomness only from the seeded RNG. Every module ships with a sibling `*.test.ts` (`npm run check:engine-tests`) and the folder keeps 95% line coverage.

Contracts C1–C3 (`game/types.ts`, `selector.ts`, `ports.ts`) are written by `/inc1-02-contracts` and change only through the integration owner (docs/CONTRACTS.md). `game/` and `npc/` changes need the `human-reviewed` PR label.

`npc/` is the Versus opponent (§5): `normal.ts` (Φ, Φ⁻¹), `lognormal.ts` (calibration and sampling), `npc.ts` (presets and the C3 `NpcModel`, the reducer's default). The Monte Carlo acceptance test (§5.5) runs with fixed seeds in CI; a nightly run with a fresh seed is `NPC_MC_SEED=random npm run test:engine -- --testPathPatterns src/engine/npc/npc.montecarlo` (the seed is in the test titles; replay one with `NPC_MC_SEED=<seed>`).
