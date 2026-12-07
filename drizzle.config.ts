// drizzle-kit config (§6.7). `npx drizzle-kit generate` writes SQL and the journal to
// src/db/migrations; `npm run gen:migrations` then bundles them for the app. The schema and every
// migration are contract C4 (docs/CONTRACTS.md): change them only through the integration owner.
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  strict: true,
  verbose: true,
});
