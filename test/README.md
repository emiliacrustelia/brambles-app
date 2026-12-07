# test

Shared test helpers and suites outside the engine: `sql/` (better-sqlite3 query tests, `npm run test:sql`), fixtures and the fake clock. Engine tests live next to their modules in `src/engine/`.

- `fakes/`: `FakeClock` and `FakeWallClock`, recording platform adapters, `ScriptedNpcModel` and in-memory repositories (`createInMemoryRepos`). Not contracts; they implement the contract interfaces so streams can build before the real adapters land.
- `contracts/repos.contract.ts`: the shared C5 repository suite. `repos.fake.test.ts` runs it against the fakes; step 03b runs it against the real repositories (from `test/sql/`).
- `sql/migrate.ts`: opens a better-sqlite3 database with the bundled migrations (the app's own SQL).
