// SQLite storage for the diagnostics log (PLAN §6.13): its own file, `diagnostics.db`, in the cache
// directory (not backed up, A44). It is not part of the app database's migrations (C4): the file
// holds one disposable table, created here with `IF NOT EXISTS`. Hand-written SQL, bound
// parameters only. Rows read back are re-validated against the schema, so a tampered or old row
// can never put an unlisted field into a report.
import type { SqlDriver } from '@/db/driver';
import { ERROR_CODES, isErrorCode, WARNING_REASONS } from '@/errors/codes';
import type { DiagStorage } from './log';
import { isValidFrame, isValidRoute } from './scrubber';
import { CONTEXT_VALIDATORS, EVENT_KINDS, MAX_FRAMES, parseUtcMinute, SEVERITIES, type DiagEvent } from './schema';

export const DIAGNOSTICS_DB_NAME = 'diagnostics.db';

const CREATE = `CREATE TABLE IF NOT EXISTS diag_event (
  fingerprint TEXT PRIMARY KEY CHECK (length(fingerprint) = 16),
  last_seen   TEXT NOT NULL,
  json        TEXT NOT NULL
)`;
const CREATE_INDEX = 'CREATE INDEX IF NOT EXISTS diag_event_last_seen ON diag_event (last_seen)';

const has = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

/** Rebuilds an event from stored JSON, or null when anything is off. */
export function parseStoredEvent(json: string): DiagEvent | null {
  try {
    const o: unknown = JSON.parse(json);
    if (typeof o !== 'object' || o === null) return null;
    const e = o as Record<string, unknown>;
    if (typeof e.fingerprint !== 'string' || !/^[0-9a-f]{16}$/.test(e.fingerprint)) return null;
    if (!has(EVENT_KINDS, e.kind) || !has(SEVERITIES, e.severity)) return null;
    const code = e.code;
    const kindOk =
      isErrorCode(code) ? ERROR_CODES[code] === e.kind : has(WARNING_REASONS, code) && e.kind === 'input';
    if (!kindOk || typeof code !== 'string') return null;
    if (typeof e.firstSeen !== 'string' || Number.isNaN(parseUtcMinute(e.firstSeen))) return null;
    if (typeof e.lastSeen !== 'string' || Number.isNaN(parseUtcMinute(e.lastSeen))) return null;
    if (typeof e.count !== 'number' || !Number.isInteger(e.count) || e.count < 1) return null;
    const frames = Array.isArray(e.frames) ? e.frames.filter((f): f is string => typeof f === 'string' && isValidFrame(f)).slice(0, MAX_FRAMES) : [];
    const route = typeof e.route === 'string' && isValidRoute(e.route) ? e.route : null;
    const context: Record<string, string> = {};
    if (typeof e.context === 'object' && e.context !== null) {
      for (const [k, v] of Object.entries(e.context)) {
        if (Object.prototype.hasOwnProperty.call(CONTEXT_VALIDATORS, k) && typeof v === 'string' && CONTEXT_VALIDATORS[k](v)) context[k] = v;
      }
    }
    return {
      fingerprint: e.fingerprint,
      kind: e.kind,
      code: code as DiagEvent['code'],
      severity: e.severity,
      frames,
      route,
      context,
      count: e.count,
      firstSeen: e.firstSeen,
      lastSeen: e.lastSeen,
    };
  } catch {
    return null;
  }
}

export async function createSqliteStorage(driver: SqlDriver): Promise<DiagStorage> {
  await driver.run(CREATE);
  await driver.run(CREATE_INDEX);
  return {
    async readAll() {
      const rows = await driver.all<{ json: string }>('SELECT json FROM diag_event ORDER BY last_seen DESC');
      const out: DiagEvent[] = [];
      for (const r of rows) {
        const e = parseStoredEvent(r.json);
        if (e) out.push(e);
      }
      return out;
    },
    async upsert(event) {
      await driver.run(
        `INSERT INTO diag_event (fingerprint, last_seen, json) VALUES (?, ?, ?)
         ON CONFLICT (fingerprint) DO UPDATE SET last_seen = excluded.last_seen, json = excluded.json`,
        [event.fingerprint, event.lastSeen, JSON.stringify(event)],
      );
    },
    async remove(fingerprints) {
      for (const fp of fingerprints) await driver.run('DELETE FROM diag_event WHERE fingerprint = ?', [fp]);
    },
    async clear() {
      await driver.run('DELETE FROM diag_event');
    },
  };
}

/** The synchronous subset of expo-sqlite's `SQLiteDatabase` (and of a better-sqlite3 adapter in tests). */
export interface SyncDb {
  execSync(sql: string): void;
  runSync(sql: string, params: (string | number | null)[]): unknown;
  getAllSync<T>(sql: string, params: (string | number | null)[]): T[];
  /** Async twins on the same connection: non-fatal writes use these so they never block the JS thread. */
  runAsync(sql: string, params: (string | number | null)[]): Promise<unknown>;
  getAllAsync<T>(sql: string, params: (string | number | null)[]): Promise<T[]>;
}

const UPSERT = `INSERT INTO diag_event (fingerprint, last_seen, json) VALUES (?, ?, ?)
         ON CONFLICT (fingerprint) DO UPDATE SET last_seen = excluded.last_seen, json = excluded.json`;

/**
 * The same storage over a synchronous connection, opened eagerly at startup. Its `*Sync` methods
 * let a fatal JS error be written before React Native's handler ends the app (§6.13).
 */
export function createSyncSqliteStorage(db: SyncDb): DiagStorage {
  db.execSync(CREATE);
  db.execSync(CREATE_INDEX);
  const readAllSync = (): DiagEvent[] => {
    const out: DiagEvent[] = [];
    for (const r of db.getAllSync<{ json: string }>('SELECT json FROM diag_event ORDER BY last_seen DESC', [])) {
      const e = parseStoredEvent(r.json);
      if (e) out.push(e);
    }
    return out;
  };
  const upsertSync = (event: DiagEvent): void => {
    db.runSync(UPSERT, [event.fingerprint, event.lastSeen, JSON.stringify(event)]);
  };
  const removeSync = (fps: readonly string[]): void => {
    for (const fp of fps) db.runSync('DELETE FROM diag_event WHERE fingerprint = ?', [fp]);
  };
  return {
    async readAll() {
      const out: DiagEvent[] = [];
      for (const r of await db.getAllAsync<{ json: string }>('SELECT json FROM diag_event ORDER BY last_seen DESC', [])) {
        const e = parseStoredEvent(r.json);
        if (e) out.push(e);
      }
      return out;
    },
    async upsert(event) {
      await db.runAsync(UPSERT, [event.fingerprint, event.lastSeen, JSON.stringify(event)]);
    },
    async remove(fps) {
      for (const fp of fps) await db.runAsync('DELETE FROM diag_event WHERE fingerprint = ?', [fp]);
    },
    async clear() {
      await db.runAsync('DELETE FROM diag_event', []);
    },
    readAllSync,
    upsertSync,
    removeSync,
  };
}
