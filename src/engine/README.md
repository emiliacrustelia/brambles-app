# src/engine

Pure TypeScript game engine (PLAN §2–§5, §6.4). No imports from React, React Native or Expo; time comes only from the injected clock, randomness only from the seeded RNG. Every module ships with a sibling `*.test.ts` (`npm run check:engine-tests`) and the folder keeps 95% line coverage.

Contracts C1–C3 (`game/types.ts`, `selector.ts`, `ports.ts`) are written by `/inc1-02-contracts` and change only through the integration owner (docs/CONTRACTS.md). `game/` and `npc/` changes need the `human-reviewed` PR label.
