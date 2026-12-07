// better-sqlite3 implementation of the SqlDriver port, for the SQL tests (PLAN §14.3). It runs the
// same migration SQL as the app (migrate.ts) and the same repository code.
import type Database from 'better-sqlite3';
import type { SqlDriver, SqlParams } from '@/db/driver';

export function betterSqliteDriver(db: Database.Database): SqlDriver {
  const driver: SqlDriver = {
    run: async (sql, params: SqlParams = []) => {
      const r = db.prepare(sql).run(...params);
      return { changes: r.changes, lastInsertRowId: Number(r.lastInsertRowid) };
    },
    all: async <T>(sql: string, params: SqlParams = []) => db.prepare(sql).all(...params) as T[],
    get: async <T>(sql: string, params: SqlParams = []) => (db.prepare(sql).get(...params) as T | undefined) ?? null,
    transaction: async <T>(fn: (tx: SqlDriver) => Promise<T>) => {
      db.exec('BEGIN');
      try {
        const out = await fn(driver);
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return driver;
}
