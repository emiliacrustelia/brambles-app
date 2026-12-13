// openAppDatabase (PLAN §6.7): pragmas, migrations, typed failures, the SQLite version floor and
// the exclusive-transaction driver. expo-sqlite and Drizzle's migrator are mocked.
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { deleteDatabaseAsync, openDatabaseSync } from 'expo-sqlite';
import { expoDriver, openAppDatabase } from './client';

jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn(), deleteDatabaseAsync: jest.fn(async () => undefined) }));
jest.mock('drizzle-orm/expo-sqlite', () => ({ drizzle: jest.fn(() => ({ fake: 'drizzle' })) }));
jest.mock('drizzle-orm/expo-sqlite/migrator', () => ({ migrate: jest.fn() }));

const SECRET = 'secret-driver-text-Maya-4242';

function fakeDb(version = '3.45.1') {
  const txn = {
    runAsync: jest.fn(async () => ({ changes: 1, lastInsertRowId: 9 })),
    getAllAsync: jest.fn(async () => [{ a: 1 }]),
    getFirstAsync: jest.fn(async () => ({ a: 1 })),
  };
  return {
    txn,
    execSync: jest.fn(),
    runAsync: jest.fn(async () => ({ changes: 0, lastInsertRowId: 0 })),
    getAllAsync: jest.fn(async () => []),
    getFirstAsync: jest.fn(async () => ({ v: version })),
    withTransactionAsync: jest.fn(),
    withExclusiveTransactionAsync: jest.fn(async (task: (t: typeof txn) => Promise<void>) => task(txn)),
  };
}

const open = openDatabaseSync as jest.Mock;
const migrateMock = migrate as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  migrateMock.mockResolvedValue(undefined);
});

describe('openAppDatabase', () => {
  it('opens mathfacts.db, sets WAL and foreign_keys, migrates, and returns repos', async () => {
    const db = fakeDb();
    open.mockReturnValue(db);
    const res = await openAppDatabase();
    expect(res.ok).toBe(true);
    expect(open).toHaveBeenCalledWith('mathfacts.db');
    expect(db.execSync).toHaveBeenCalledWith('PRAGMA journal_mode = WAL;');
    expect(db.execSync).toHaveBeenCalledWith('PRAGMA foreign_keys = ON;');
    expect(migrateMock).toHaveBeenCalledTimes(1);
    expect(res.ok && Object.keys(res.repos)).toEqual(
      expect.arrayContaining(['profiles', 'cards', 'games', 'attempts', 'settings', 'queries', 'writeQueue']),
    );
  });

  it('returns DB_OPEN_FAILED when opening throws, without the driver text', async () => {
    open.mockImplementation(() => {
      throw new Error(SECRET);
    });
    const res = await openAppDatabase();
    expect(res).toMatchObject({ ok: false, code: 'DB_OPEN_FAILED' });
    expect(JSON.stringify(res)).not.toContain(SECRET);
    expect(migrateMock).not.toHaveBeenCalled();
  });

  it('returns DB_OPEN_FAILED when a pragma throws', async () => {
    const db = fakeDb();
    db.execSync.mockImplementation(() => {
      throw new Error(SECRET);
    });
    open.mockReturnValue(db);
    expect(await openAppDatabase()).toMatchObject({ ok: false, code: 'DB_OPEN_FAILED' });
  });

  it('returns DB_MIGRATION_FAILED when migrate rejects, without the driver text', async () => {
    open.mockReturnValue(fakeDb());
    migrateMock.mockRejectedValue(new Error(SECRET));
    const res = await openAppDatabase();
    expect(res).toMatchObject({ ok: false, code: 'DB_MIGRATION_FAILED' });
    expect(JSON.stringify(res)).not.toContain(SECRET);
  });

  it.each(['3.24.0', '3.9.2', '2.8.17', 'garbage'])('rejects SQLite %s (below 3.25)', async (v) => {
    open.mockReturnValue(fakeDb(v));
    expect(await openAppDatabase()).toMatchObject({ ok: false, code: 'DB_OPEN_FAILED' });
    expect(migrateMock).not.toHaveBeenCalled();
  });

  it.each(['3.25.0', '3.54.1', '4.0.0'])('accepts SQLite %s', async (v) => {
    open.mockReturnValue(fakeDb(v));
    expect((await openAppDatabase()).ok).toBe(true);
  });
});

describe('expoDriver', () => {
  it('runs a transaction on the exclusive connection and returns the result', async () => {
    const db = fakeDb();
    const driver = expoDriver(db as never);
    const out = await driver.transaction(async (tx) => {
      const r = await tx.run('UPDATE t SET a = ?', [1]);
      expect(r).toEqual({ changes: 1, lastInsertRowId: 9 });
      expect(await tx.get('SELECT 1')).toEqual({ a: 1 });
      return 'done';
    });
    expect(out).toBe('done');
    expect(db.withTransactionAsync).not.toHaveBeenCalled();
    expect(db.txn.runAsync).toHaveBeenCalledWith('UPDATE t SET a = ?', [1]);
    expect(db.runAsync).not.toHaveBeenCalled();
  });

  it('propagates a failure from the task (the transaction rolls back)', async () => {
    const db = fakeDb();
    db.withExclusiveTransactionAsync.mockImplementation(async (task) => task(db.txn));
    const driver = expoDriver(db as never);
    await expect(driver.transaction(async () => Promise.reject(new Error('x')))).rejects.toThrow();
  });
});

describe('rawDatabase (safe mode access)', () => {
  it('a failed migration still hands safe mode the file URI, a checkpoint and a delete', async () => {
    const db = { ...fakeDb(), databasePath: '/data/SQLite/mathfacts.db', closeAsync: jest.fn(async () => undefined) };
    const rows = (v: unknown) => jest.fn(async () => v) as unknown as typeof db.getAllAsync;
    db.getAllAsync = rows([{ busy: 0 }]);
    open.mockReturnValue(db);
    migrateMock.mockRejectedValue(new Error(SECRET));
    const res = await openAppDatabase();
    expect(res.ok).toBe(false);
    expect(res.raw.fileUri).toBe('file:///data/SQLite/mathfacts.db');
    expect(await res.raw.checkpoint()).toBe(true);
    db.getAllAsync = rows([{ busy: 1 }]);
    expect(await res.raw.checkpoint()).toBe(false);
    db.getAllAsync = jest.fn(async () => {
      throw new Error(SECRET);
    }) as unknown as typeof db.getAllAsync;
    await expect(res.raw.checkpoint()).rejects.toMatchObject({ code: 'DB_CHECKPOINT_FAILED', message: 'DB_CHECKPOINT_FAILED' });
  });

  it('deleteFile closes the connection and deletes the database by name', async () => {
    const db = { ...fakeDb(), databasePath: '/data/SQLite/mathfacts.db', closeAsync: jest.fn(async () => undefined) };
    open.mockReturnValue(db);
    migrateMock.mockRejectedValue(new Error('x'));
    const res = await openAppDatabase();
    await res.raw.deleteFile();
    expect(db.closeAsync).toHaveBeenCalled();
    expect(deleteDatabaseAsync).toHaveBeenCalledWith('mathfacts.db');
  });

  it('when opening failed there is no URI and checkpoint rejects with its code', async () => {
    open.mockImplementation(() => {
      throw new Error(SECRET);
    });
    const res = await openAppDatabase();
    expect(res.raw.fileUri).toBeNull();
    await expect(res.raw.checkpoint()).rejects.toMatchObject({ code: 'DB_CHECKPOINT_FAILED' });
  });
});
