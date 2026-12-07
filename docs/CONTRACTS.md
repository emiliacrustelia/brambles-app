# Contracts

Contracts are the interfaces that parallel streams build against. They are written on day 1 by `/02-contracts` and change **only through the `integration-owner` agent**. Every other agent reads them and must not edit them (a hook blocks it). If a stream needs a change, it stops and reports a change request; the integration owner decides, edits, bumps the version below and notifies the other streams.

CI enforces this: `npm run check:contracts` fails a PR that touches a contract file without also adding a changelog line here.

## Contract files

| # | Contract | File(s) | Plan source | Status |
| --- | --- | --- | --- | --- |
| C1 | Engine types: `Op`, `Fact`, `FactId`, `Digit`, `Outcome`, `PickReason`, `GameConfig`, `NpcConfig`, `EngineEvent`, `Effect`, `AttemptRecord`, `GameSummary`, `GameState` (+ read-only selectors), `createGame`/`step` signatures, `RULES_VERSION`, `configKey`/`validateConfig` signatures | `src/engine/game/types.ts` | §2.6, §2.7, §3.1, §4.8, §6.4 | v1 |
| C2 | `Selector` interface (`pick`, `record`, `void`) and `FactStatsSnapshot` | `src/engine/selector.ts` | §3.2, §4.3, §4.8 | v1 |
| C3 | `Rng`, `Clock`, `WallClock`, `NpcModel` interfaces | `src/engine/ports.ts` | §3.2, §5.2, §6.4 | v1 |
| C4 | Database schema: migration 0001 (every table, column, CHECK and index in §7.1, §7.2 and §4.8) and the Drizzle schema. drizzle-kit numbers its first file `0000_*.sql`; the plan calls it migration 0001. Any later migration is a contract change | `src/db/migrations/**`, `src/db/schema.ts` | §4.8, §7.1, §7.2 | v1 |
| C5 | Repository, write-queue and query APIs (row types for Q1–Q10) | `src/db/types.ts` | §6.7, §7.3, §4.8 | v1 |
| C6 | Store APIs: `AppStore` (active profile, gate, notices) and `SessionStore` (`begin`, `send`, `end`), effect runner | `src/state/types.ts` | §6.5, §6.6, §6.11 | v1 |
| C7 | Theme variant component props for all nine variant components, and the resolver signature | `src/ui/variants/types.ts`, `src/theme/types.ts` | §9.3, §9.4 | v1 |
| C8 | Platform adapter interfaces (clock, AppState, haptics, keep-awake, frame rate, share, sound, document picker) | `src/platform/types.ts` | §6.1, §6.9–§6.11 | v1 |
| C9 | Typed error codes and `AppError` (code only, no message text) | `src/errors/codes.ts` | §6.13 | v1 |
| C10 | Nickname validator (written in full on day 1, with tests) and the `app_setting` keys, including gate state | `src/features/profiles/nickname.ts`, `src/db/types.ts` | A22, A39, A42, §7.1 | v1 |
| C11 | Route map (every expo-router path, its params and whether it is gated) | `docs/ROUTES.md` | §6.3, §6.6, §8.1 | v1 |

`src/theme/themes.ts` is not a contract but is equally protected: it is the designer's file, copied verbatim from `design/themes.ts`, and is replaced only by a new designer file (§9.1).

Every contract file starts with this header so agents recognise it:

```ts
// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
```

## Change procedure

1. A stream that needs a change stops and reports: the contract, the change, why, who is affected.
2. The `integration-owner` agent checks the plan, makes the smallest compatible change, updates every implementation and test that breaks, and adds a changelog line below.
3. The change merges on its own PR with CI green before streams rebase onto it.

## Changelog

| Version | Date | Contract | Change | Why |
| --- | --- | --- | --- | --- |
| 0 | (kit) | all | Planned list only | Filled in by `/02-contracts` |
| 1 | 2026-12-06 | all | Initial contracts | /inc1-02-contracts |
