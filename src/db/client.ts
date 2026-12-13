// Opens, configures and migrates the database (PLAN §6.7). Called once at startup, before the
// splash screen hides. A failure comes back as a typed code so the app can show the safe-mode
// screen (§8.2 Startup); nothing from the database or the driver's message is kept or logged.
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { deleteDatabaseAsync, openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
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

/**
 * What safe mode needs when there may be no repositories (PLAN §6.7, A41, A43): the WAL checkpoint
 * and the file's URI for the raw-database recovery export, and a way to delete the database file.
 * `fileUri` is null when the file could not be opened at all.
 */
export interface RawDatabase {
  /** `PRAGMA wal_checkpoint(TRUNCATE)`; true when the WAL was fully written back. Rejects with DB_CHECKPOINT_FAILED. */
  checkpoint(): Promise<boolean>;
  readonly fileUri: string | null;
  /** Closes the connection and deletes the database file (and its WAL); the next open starts empty. */
  deleteFile(): Promise<void>;
}

export type OpenResult =
  | { readonly ok: true; readonly repos: Repos; readonly driver: SqlDriver; readonly db: SQLiteDatabase; readonly raw: RawDatabase }
  | {
      readonly ok: false;
      readonly code: Extract<ErrorCode, 'DB_OPEN_FAILED' | 'DB_MIGRATION_FAILED'>;
      /** Always present, so safe mode can export or delete the file even without repositories. */
      readonly raw: RawDatabase;
    };

function toFileUri(path: string): string {
  return path.startsWith('file://') ? path : `file://${path}`;
}

export function rawDatabase(db: SQLiteDatabase | null, driver: SqlDriver | null): RawDatabase {
  return {
    fileUri: db && typeof db.databasePath === 'string' ? toFileUri(db.databasePath) : null,
    async checkpoint() {
      if (!driver) throw new AppError('DB_CHECKPOINT_FAILED');
      try {
        const rows = await driver.all<{ busy: number }>('PRAGMA wal_checkpoint(TRUNCATE)');
        return rows.length > 0 && rows[0].busy === 0;
      } catch {
        throw new AppError('DB_CHECKPOINT_FAILED');
      }
    },
    async deleteFile() {
      try {
        await db?.closeAsync();
      } catch {
        // A connection that will not close is deleted from under anyway.
      }
      try {
        await deleteDatabaseAsync(DATABASE_NAME);
      } catch {
        throw new AppError('DB_WRITE_FAILED');
      }
    },
  };
}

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
  let opened: SQLiteDatabase | null = null;
  try {
    db = openDatabaseSync(DATABASE_NAME);
    opened = db;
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
    return { ok: false, code: 'DB_OPEN_FAILED', raw: rawDatabase(opened, null) };
  }
  try {
    await migrate(drizzle(db), bundle as unknown as Parameters<typeof migrate>[1]);
  } catch (e) {
    log('error', toAppError(e));
    return { ok: false, code: 'DB_MIGRATION_FAILED', raw: rawDatabase(db, driver) };
  }
  return { ok: true, repos: createRepos(driver, wallClock), driver, db, raw: rawDatabase(db, driver) };
}
