# src/db

SQLite through expo-sqlite and Drizzle (PLAN §6.7, §7). `schema.ts` and `migrations/` are contract C4 and `types.ts` is C5/C10 (docs/CONTRACTS.md). After a schema change by the integration owner: `npx drizzle-kit generate`, then `npm run gen:migrations` (bundles the SQL into `migrations/migrations.ts`; CI checks it is current). Every query has a better-sqlite3 test under `test/sql/`.
