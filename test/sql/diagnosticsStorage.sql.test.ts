// diagnostics.db storage on real SQLite (PLAN §6.13, §14.3): upsert, remove, clear, ordering,
// re-validation of stored rows, and the log's caps on top of it. A separate database from
// mathfacts.db: its single table is created by the storage itself, not by a migration.
import Database from 'better-sqlite3';
import { createDiagnosticsLog } from '@/diagnostics/log';
import { createSqliteStorage, parseStoredEvent } from '@/diagnostics/sqliteStorage';
import { MAX_EVENTS, utcMinute, type DiagEvent } from '@/diagnostics/schema';
import { betterSqliteDriver } from './driver';

const T0 = Date.UTC(2026, 11, 11, 10, 0, 0);
const ev = (n: number, at = T0, extra: Partial<DiagEvent> = {}): DiagEvent => ({
  fingerprint: n.toString(16).padStart(16, '0'),
  kind: 'io',
  code: 'DB_WRITE_FULL',
  severity: 'error',
  frames: [],
  route: '/child/[profileId]',
  context: { site: 'repo' },
  count: 1,
  firstSeen: utcMinute(at),
  lastSeen: utcMinute(at),
  ...extra,
});

async function open() {
  const db = new Database(':memory:');
  const driver = betterSqliteDriver(db);
  return { db, driver, storage: await createSqliteStorage(driver) };
}

describe('diagnostics.db storage', () => {
  it('creating twice is harmless, and an empty table reads empty', async () => {
    const { driver, storage } = await open();
    await createSqliteStorage(driver);
    expect(await storage.readAll()).toEqual([]);
  });

  it('upsert replaces by fingerprint and reads newest first', async () => {
    const { storage } = await open();
    await storage.upsert(ev(1, T0));
    await storage.upsert(ev(2, T0 + 60_000));
    await storage.upsert(ev(1, T0 + 120_000, { count: 4 }));
    const rows = await storage.readAll();
    expect(rows.map((r) => r.fingerprint)).toEqual([ev(1).fingerprint, ev(2).fingerprint]);
    expect(rows[0].count).toBe(4);
  });

  it('remove and clear delete rows, with bound parameters only', async () => {
    const { storage, db } = await open();
    await storage.upsert(ev(1));
    await storage.upsert(ev(2));
    await storage.remove([ev(1).fingerprint, "x'; DROP TABLE diag_event; --"]);
    expect((await storage.readAll()).map((r) => r.fingerprint)).toEqual([ev(2).fingerprint]);
    await storage.clear();
    expect(db.prepare('SELECT count(*) AS n FROM diag_event').get()).toEqual({ n: 0 });
  });

  it('the CHECK refuses a fingerprint that is not 16 characters', async () => {
    const { db } = await open();
    expect(() => db.prepare('INSERT INTO diag_event (fingerprint, last_seen, json) VALUES (?, ?, ?)').run('short', 'x', '{}')).toThrow(/CHECK/);
  });

  it('re-validates rows: unlisted fields, bad codes and bad context are dropped on read', async () => {
    const { db, storage } = await open();
    const good = ev(1);
    const tampered = { ...ev(2), nickname: 'Zoë', context: { site: 'repo', deviceName: "Ada's phone", fatal: 'maybe' }, route: '/child/Zoë' };
    const insert = db.prepare('INSERT INTO diag_event (fingerprint, last_seen, json) VALUES (?, ?, ?)');
    insert.run(good.fingerprint, good.lastSeen, JSON.stringify(good));
    insert.run(tampered.fingerprint, tampered.lastSeen, JSON.stringify(tampered));
    insert.run(ev(3).fingerprint, ev(3).lastSeen, JSON.stringify({ ...ev(3), code: 'NOT_A_CODE' }));
    insert.run(ev(4).fingerprint, ev(4).lastSeen, 'not json');
    const rows = await storage.readAll();
    expect(rows.map((r) => r.fingerprint).sort()).toEqual([good.fingerprint, tampered.fingerprint].sort());
    const t = rows.find((r) => r.fingerprint === tampered.fingerprint);
    expect(JSON.stringify(t)).not.toMatch(/Zoë|Ada|deviceName|nickname/);
    expect(t?.route).toBeNull();
    expect(t?.context).toEqual({ site: 'repo' });
    expect(parseStoredEvent('{"fingerprint":"zz"}')).toBeNull();
  });

  it('the log keeps 200 rows on disk when 201 are added, and merges repeats', async () => {
    const { storage, db } = await open();
    const log = createDiagnosticsLog({ storage: async () => storage, now: () => T0 });
    for (let i = 0; i < MAX_EVENTS + 1; i++) log.add(ev(i, T0 + i * 60_000));
    log.add(ev(MAX_EVENTS, T0 + 999 * 60_000));
    await log.flush();
    expect(db.prepare('SELECT count(*) AS n FROM diag_event').get()).toEqual({ n: MAX_EVENTS });
    const top = (await storage.readAll())[0];
    expect(top.count).toBe(2);
    await log.clear();
    expect(db.prepare('SELECT count(*) AS n FROM diag_event').get()).toEqual({ n: 0 });
  });
});
