// A minimal async SQL port (PLAN §6.7). Repositories and queries are written against this, so the
// same hand-written SQL runs on expo-sqlite in the app (client.ts) and on better-sqlite3 in the
// SQL tests (test/sql/driver.ts). Bound parameters only: values never go into the SQL text.
import { getDiagnostics } from '@/diagnostics/recorder';
import { AppError } from '@/errors/codes';

export type SqlValue = string | number | null;
export type SqlParams = readonly SqlValue[];

export interface RunResult {
  readonly changes: number;
  readonly lastInsertRowId: number;
}

export interface SqlDriver {
  run(sql: string, params?: SqlParams): Promise<RunResult>;
  all<T>(sql: string, params?: SqlParams): Promise<T[]>;
  get<T>(sql: string, params?: SqlParams): Promise<T | null>;
  /** Runs `fn` in one transaction: commit when it resolves, roll back when it rejects. */
  transaction<T>(fn: (tx: SqlDriver) => Promise<T>): Promise<T>;
}

/**
 * Maps whatever the SQLite layer threw to a typed code. The driver's message is read only to pick
 * the code and is never kept or logged (§6.13): the result carries the code and nothing else.
 */
export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  let text = '';
  if (typeof e === 'object' && e !== null) {
    const o = e as { code?: unknown; message?: unknown };
    text = `${typeof o.code === 'string' ? o.code : ''} ${typeof o.message === 'string' ? o.message : ''}`;
  }
  if (/SQLITE_FULL|disk is full/i.test(text)) return new AppError('DB_WRITE_FULL');
  if (/SQLITE_CONSTRAINT|constraint failed|FOREIGN KEY/i.test(text)) return new AppError('DB_INTEGRITY');
  return new AppError('DB_WRITE_FAILED');
}

/**
 * Runs `fn`, converting anything it throws into an AppError. The typed error is recorded in the
 * local diagnostics log (§6.13: the repository adapter is a capture point) and rethrown.
 */
export async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const typed = toAppError(e);
    getDiagnostics()?.recordError(typed, { code: typed.code, site: 'repo', source: 'adapter' });
    throw typed;
  }
}
