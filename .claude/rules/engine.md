---
paths:
  - "src/engine/**"
---

# Engine rules (PLAN §2, §3, §4, §5, §6.4, §14.2)

- Pure TypeScript. No imports from `react`, `react-native` or `expo-*`; no `Date.now()`, `performance.now()`, `Math.random()`, timers or I/O. Time comes from the event's `now` (monotonic) and `wallNow` (pause cap only); randomness from the seeded `Rng` streams `'child'` and `'npc'` (§3.2).
- `step(state, event)` is pure and returns `{ state, effects }`. Before handling any event, process every deadline already due, in time order (§2.7 engine contract). A late callback never extends a game.
- Store timestamps, never tick counters (§6.4). Game time runs only in the Answering state (A4).
- The NPC uses its own RNG stream and exactly three uniforms per problem (§5.2), so child input never changes its sequence (A11).
- Every module ships with tests in the same commit: example tables from §14.2 plus fast-check properties. Keep `src/engine` line coverage at 95% or more.
- Types live in the contract files (`src/engine/game/types.ts`, `src/engine/selector.ts`, `src/engine/ports.ts`); do not edit them unless you are the integration-owner.
