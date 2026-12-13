# Contracts

Contracts are the interfaces that parallel streams build against. They are written on day 1 by `/02-contracts` and change **only through the `integration-owner` agent**. Every other agent reads them and must not edit them (a hook blocks it). If a stream needs a change, it stops and reports a change request; the integration owner decides, edits, bumps the version below and notifies the other streams.

CI enforces this: `npm run check:contracts` fails a PR that touches a contract file without also adding a changelog line here.

## Contract files

| # | Contract | File(s) | Plan source | Status |
| --- | --- | --- | --- | --- |
| C1 | Engine types: `Op`, `Fact`, `FactId`, `Digit`, `Outcome`, `PickReason`, `GameConfig`, `NpcConfig`, `EngineEvent`, `Effect`, `AttemptRecord`, `GameSummary`, `GameState` (+ read-only selectors), `createGame`/`step` signatures, `RULES_VERSION`, `configKey`/`validateConfig` signatures | `src/engine/game/types.ts` | §2.6, §2.7, §3.1, §4.8, §6.4 | v2 |
| C2 | `Selector` interface (`pick`, `record`, `void`) and `FactStatsSnapshot` | `src/engine/selector.ts` | §3.2, §4.3, §4.8 | v1 |
| C3 | `Rng`, `Clock`, `WallClock`, `NpcModel` interfaces | `src/engine/ports.ts` | §3.2, §5.2, §6.4 | v1 |
| C4 | Database schema: migration 0001 (every table, column, CHECK and index in §7.1, §7.2 and §4.8) and the Drizzle schema. drizzle-kit numbers its first file `0000_*.sql`; the plan calls it migration 0001. Any later migration is a contract change | `src/db/migrations/**`, `src/db/schema.ts` | §4.8, §7.1, §7.2 | v1 |
| C5 | Repository, write-queue and query APIs (row types for Q1–Q10) | `src/db/types.ts` | §6.7, §7.3, §4.8, §7.5 | v2 |
| C6 | Store APIs: `AppStore` (active profile, gate, notices) and `SessionStore` (`begin`, `send`, `end`), effect runner | `src/state/types.ts` | §6.5, §6.6, §6.11 | v1 |
| C7 | Theme variant component props for all nine variant components, and the resolver signature | `src/ui/variants/types.ts`, `src/theme/types.ts` | §9.3, §9.4, §8.2 | v2 |
| C8 | Platform adapter interfaces (clock, AppState, haptics, keep-awake, frame rate, share, sound, document picker, native diagnostics reader) | `src/platform/types.ts` | §6.1, §6.9–§6.11, §6.13, §7.5 | v4 |
| C9 | Typed error codes and `AppError` (code only, no message text) | `src/errors/codes.ts` | §6.13 | v2 |
| C10 | Nickname validator (written in full on day 1, with tests) and the `app_setting` keys, including gate state | `src/features/profiles/nickname.ts`, `src/db/types.ts` | A22, A39, A42, §7.1 | v1 |
| C11 | Route map (every expo-router path, its params and whether it is gated) | `docs/ROUTES.md` | §6.3, §6.6, §8.1, §6.13 | v5 |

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
| 2 | 2026-12-07 | C1 | `View` gains optional `wallNow`: `view(state, now, wallNow?)`. `GameView.pause` becomes the new `PauseView`: `pausedWallMs` now includes the running pause when `wallNow` is given and the phase is 'paused' (negative delta counts as 0), plus new `overCap: boolean` (`pausedWallMs > 600000`, so 10:00 is not over). Without `wallNow`, both reflect ended pauses only. Doc only: Versus `GameState.npc` is null until START, and before START `view` shows NPC score 0 and a tie | CR1: §2.5 wants the pause screen to show "paused for a long time" before Resume, but WAKE has no `wallNow` and `view` took none (smallest compatible change, human-approved). CR2: documents the engine's NPC setup at START (§2.7, §5.4) so UI streams don't expect NPC state in 'ready' |
| 3 | 2026-12-07 | C11 | Doc only, no route added or removed: drop the `STUB_HREFS` reference (03d replaced the step-01 stub list with the real picker, so the route files in `app/` are the list in code); the `/parent/diagnostics` row says "not built yet" instead of referring to the stub list; the `app/_layout.tsx` row names the gate cooldown, AppState binding and `src/features/startup/` | inc1-03z integration: `STUB_HREFS` no longer exists after 03d; keeps C11 accurate |
| 4 | 2026-12-11 | C5 | Additive: `BackupRows` (`profiles`, `gameCards`, `games`, `attempts` as the existing domain shapes, each ordered by id, plus `settings` limited to `BackupSettingKey`), `BackupRepo { readAll(): Promise<BackupRows> }` and `Repos.backup`. `readAll` runs on the write queue and reads every table in one transaction; gate state and `restore_in_progress` are never read. Implemented in `src/db/repos/backup.ts` (row mappers in the other repo files are now exported), the in-memory fake and the shared contract suite | Increment 2 export stream: JSON backup and CSV export (§7.5, A21, A43) need one consistent snapshot of every table, and the Increment 4 undo snapshot (A39, A41) uses the same read. No existing API changes |
| 5 | 2026-12-11 | C7 | Additive: `HeatMapCellProps.selected?: boolean` (absent = false). Variants show it with a shape cue, never colour alone, and set `accessibilityState.selected` | Increment 2 fact-maps stream: the cell detail sheet (§8.2 Fact maps, §3.4) needs the open cell marked (§10.1, §10.2). Existing variants compile unchanged |
| 6 | 2026-12-11 | C8 | Additive: `ShareAdapter.writeExportFile(fileName, contents): Promise<string>` (writes `<cache>/exports/<fileName>`, rejects with `EXPORT_WRITE_FAILED` only), `deleteExportFile(uri): Promise<void>` (idempotent) and `sweepExports(): Promise<number>` (launch sweep, never throws). Fake updated; the real adapter is the export stream's `src/platform/share.ts` (needs `human-reviewed`) | Increment 2 export stream: A43 wants exports in the cache directory, deleted after the share sheet closes, with a sweep at launch; keeps expo-file-system behind the platform port so features stay testable with fakes |
| 7 | 2026-12-11 | C9 | Additive: `EXPORT_DELETE_FAILED`, `EXPORT_SWEEP_FAILED`, `ASSET_LOAD_FAILED`, `IOS_DISK_WRITE_EXCEPTION` (io); `JAVA_CRASH`, `IOS_CPU_EXCEPTION`, `IOS_LAUNCH_DIAGNOSTIC` (native); `EXPO_UPDATES_IN_PROD` (dev). `src/platform/share.ts` logs its delete and sweep warnings with the two new export codes (typed as `ErrorCode`); codes and share tests updated | Increment 3 diagnostics stream: every §6.13 row needs a typed code for what it captures (asset load, MetricKit disk-write, CPU and launch diagnostics, Android `REASON_CRASH` apart from native crashes, `expo-updates` present), and the export delete/sweep warnings used untyped strings. No code removed or reclassified |
| 8 | 2026-12-11 | C8 | Additive: `NativeExitRecord` (`source: 'metricKit' \| 'exitInfo'`, `raw` JSON string, untrusted, parsed JS-side to C9 codes and stored only through the i3-04 scrubber), `NativeDiagnosticsSnapshot` (`records`, `previousExitClean`, `permissionDrift`, `provenance` with `bundleId`, `gitSha`, `buildNumber`, `easBuildId`, `debuggable`, `embeddedProvision`), `DiagnosticsReaderAdapter { readNextLaunch(): Promise<NativeDiagnosticsSnapshot \| null> }` (null when the flag is off or the module is missing; never throws; each record returned once) and `PlatformAdapters.diagnostics`. Doc only: `SoundAdapter` (preload replaces the set and is idempotent; ambient session on the first call; play with no set or volume 0 is a no-op). `noopDiagnosticsReader` in `src/platform/diagnostics.ts`, wired in `src/platform/index.ts` (`PlayPlatform` gains `diagnostics`); `FakeDiagnosticsReader` in `test/fakes/platform.ts`; tests. Needs `human-reviewed` | Increment 3: the diagnostics stream (§6.13 next-launch reads, A45) builds against the port while the native module is written; the sound stream (§6.10, inc3-02) needed the preload/play semantics pinned down. Existing adapters compile unchanged |
| 9 | 2026-12-11 | C11 | Doc only, no route added or removed: the root layout and every route export an expo-router `ErrorBoundary` that records `RENDER_ERROR` with the parameter-stripped route template | Increment 3 diagnostics stream: §6.13 wants a root boundary plus one per route; stating it in the route map makes it part of what each UI stream builds |
| 10 | 2026-12-12 | C8, C11 | Doc only, no type, signature, route or behaviour change. C8 (v4): the `NativeExitRecord.raw` comment describes the reduced shapes the native modules return: iOS `metricKit` is one object per MXDiagnosticPayload keyed by diagnostic kind (`crashDiagnostics`, `hangDiagnostics`, `cpuExceptionDiagnostics`, `diskWriteExceptionDiagnostics`, `appLaunchDiagnostics`), each an array of empty objects whose length is the count (at most 50 per kind, at most 20 records queued); Android `exitInfo` is an array of `{"reason": int}` for the exits since the last read (at most 16, API 30+); no stacks, trace text, descriptions, process names, timestamps or device fields. C11 (v5): the `/parent/diagnostics` row says the route is built (`app/parent/diagnostics.tsx`, gated, reached from the dashboard: status line, View details, Send a report through the share sheet, Clear) instead of "not built yet" | inc3-06 release: review note m9 on i3-05 (PR #55, 3cc86d8) found the C8 comment still described full MetricKit and ApplicationExitInfo payloads; the C11 row was stale after i3-04 (PR #52, d2a3e20) added the route. The `src/platform/types.ts` comment change needs `human-reviewed` |

Not a contract (same PR): `src/engine/bands.ts` (with `bands.test.ts`) is the shared familiarity-bands helper that the fact-maps and adaptive-practice streams both import instead of the §7.4 `BANDS_MS` constant. Client decision 2026-12-11 (§16.2 question 6): answers 0–9 keep 2 / 3 / 5 / 8 s, answers 10–144 use 3 / 4.5 / 7.5 / 12 s. It can change without a changelog row, but both streams must agree.
