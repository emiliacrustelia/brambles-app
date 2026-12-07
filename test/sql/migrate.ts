// SQL test harness (PLAN §14.3): applies the bundled migrations (the same SQL the app runs,
// src/db/migrations/migrations.ts) to a better-sqlite3 database with the app's pragmas (§6.7).
import Database from 'better-sqlite3';
import bundle from '@/db/migrations/migrations';

export function openMigratedDb(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  for (const entry of bundle.journal.entries) {
    const key = `m${String(entry.idx).padStart(4, '0')}` as keyof typeof bundle.migrations;
    for (const stmt of bundle.migrations[key].split('--> statement-breakpoint')) {
      if (stmt.trim()) db.exec(stmt);
    }
  }
  return db;
}
