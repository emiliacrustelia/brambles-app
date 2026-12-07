// Opens, configures and migrates the database (PLAN §6.7). Called once at startup, before the
// splash screen hides. A failure comes back as a typed code so the app can show the safe-mode
// screen (§8.2 Startup); nothing from the database or the driver's message is kept or logged.
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import type { WallClock } from '@/engine/ports';
import { AppError, type ErrorCode } from '@/errors/codes';
import { log } from '@/platform/log';
import bundle from './migrations/migrations';
import { createRepos } from './repos';
import { toAppError, type SqlDriver, type SqlParams } from './driver';
import type { Repos } from './types';

export const DATABASE_NAME = 'mathfacts.db';
/** Window functions (Q6, Q8, Q9) need SQLite 3.25 (§6.7). */
export const MIN_SQLITE = { major: 3, minor: 25 } as const;

export type OpenResult =
  | { readonly ok: true; readonly repos: Repos; readonly driver: SqlDriver; readonly db: SQLiteDatabase }
  | { readonly ok: false; readonly code: Extract<ErrorCode, 'DB_OPEN_FAILED' | 'DB_MIGRATION_FAILED'> };

const systemWallClock: WallClock = { now: () => Date.now() };

type Queryable = Pick<SQLiteDatabase, 'runAsync' | 'getAllAsync' | 'getFirstAsync'>;

function queryDriver(q: Queryable, transaction: SqlDriver['transaction']): SqlDriver {
  return {
    run: async (sql, params: SqlParams = []) => {
      const r = await q.runAsync(sql, [...params]);
      return { changes: r.changes, lastInsertRowId: r.lastInsertRowId };
    },
    all: <T>(sql: string, params: SqlParams = []) => q.getAllAsync<T>(sql, [...params]),
    get: <T>(sql: string, params: SqlParams = []) => q.getFirstAsync<T>(sql, [...params]),
    transaction,
  };
}

/**
 * Adapts an expo-sqlite connection to the SqlDriver port. Transactions use
 * `withExclusiveTransactionAsync`: the task runs on its own connection (`txn`), so an unqueued read
 * on the main connection can never run inside the open transaction. The write queue guarantees no
 * other write is in flight (an exclusive transaction makes concurrent writes fail with "database
 * is locked"); WAL lets reads on the main connection see the last committed state meanwhile.
 */
export function expoDriver(db: SQLiteDatabase): SqlDriver {
  return queryDriver(db, async <T,>(fn: (tx: SqlDriver) => Promise<T>) => {
    let result: T | undefined;
    await db.withExclusiveTransactionAsync(async (txn) => {
      const nested: SqlDriver = queryDriver(txn, () => Promise.reject(new AppError('DB_WRITE_FAILED')));
      result = await fn(nested);
    });
    return result as T;
  });
}

function parseVersion(v: string | undefined): { major: number; minor: number } | null {
  const m = /^(\d+)\.(\d+)/.exec(v ?? '');
  return m ? { major: Number(m[1]), minor: Number(m[2]) } : null;
}

/** Opens the database, sets the pragmas, runs the bundled migrations and builds the repositories. */
export async function openAppDatabase(wallClock: WallClock = systemWallClock): Promise<OpenResult> {
  let db: SQLiteDatabase;
  let driver: SqlDriver;
  try {
    db = openDatabaseSync(DATABASE_NAME);
    db.execSync('PRAGMA journal_mode = WAL;');
    db.execSync('PRAGMA foreign_keys = ON;');
    driver = expoDriver(db);
    const row = await driver.get<{ v: string }>('SELECT sqlite_version() AS v');
    const version = parseVersion(row?.v);
    // Development builds only (log() is silent in production); the version string stays out of the log.
    if (version) log('info', 'DB_SQLITE_VERSION', version);
    if (!version || version.major < MIN_SQLITE.major || (version.major === MIN_SQLITE.major && version.minor < MIN_SQLITE.minor)) {
      throw new AppError('DB_OPEN_FAILED');
    }
  } catch {
    return { ok: false, code: 'DB_OPEN_FAILED' };
  }
  try {
    await migrate(drizzle(db), bundle as unknown as Parameters<typeof migrate>[1]);
  } catch (e) {
    log('error', toAppError(e).code);
    return { ok: false, code: 'DB_MIGRATION_FAILED' };
  }
  return { ok: true, repos: createRepos(driver, wallClock), driver, db };
}
