// BackupRepo write side (C5 v3, PLAN §7.5 step 6, §6.7, A41, A43, A44) on better-sqlite3, beyond
// the shared contract suite: the foreign-key check rolls a restore back, and the WAL checkpoint on
// a real file (complete, busy, failed).
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import type { SqlDriver } from '@/db/driver';
import { createRepos } from '@/db/repos';
import type { GameConfig } from '@/engine/game/types';
import { isAppError } from '@/errors/codes';
import { FakeWallClock } from '../fakes/clock';
import { attemptRecord } from '../contracts/repos.contract';
import { betterSqliteDriver } from './driver';
import { openMigratedDb } from './migrate';

const SPRINT: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul'] };
const KEY = 'r1|sprint|d=180|f=off|ops=mul';

async function seed(repos: ReturnType<typeof createRepos>) {
  const res = await repos.profiles.create({ nickname: 'Maya', colour: 'slate', glyph: 'circle' });
  if (!res.ok) throw new Error('fixture');
  const g = await repos.games.start({
    profileId: res.profile.id,
    cardId: null,
    config: SPRINT,
    configKey: KEY,
    seed: 7,
    rulesVersion: 1,
    appVersion: '0.4.0',
    themeId: 'sunnySquares',
  });
  for (let seq = 1; seq <= 20; seq++) await repos.attempts.insert(g.id, res.profile.id, attemptRecord(seq));
}

async function codeOf(p: Promise<unknown>): Promise<string | null> {
  const e = await p.then(
    () => null,
    (err: unknown) => err,
  );
  return isAppError(e) ? e.code : null;
}

describe('replaceAll and PRAGMA foreign_key_check (A41)', () => {
  it('rolls back with DB_INTEGRITY when the check finds an orphan the inserts let through', async () => {
    const db = openMigratedDb();
    const repos = createRepos(betterSqliteDriver(db), new FakeWallClock());
    await seed(repos);
    const before = await repos.backup.readAll();
    // With enforcement off the orphan inserts succeed, so only the explicit check can catch it.
    db.pragma('foreign_keys = OFF');
    const orphan = { ...before.attempts[0], id: 500, seq: 99, gameId: 4242 };
    expect(await codeOf(repos.backup.replaceAll({ ...before, attempts: [...before.attempts, orphan] }))).toBe(
      'DB_INTEGRITY',
    );
    db.pragma('foreign_keys = ON');
    expect(await repos.backup.readAll()).toEqual(before);
    db.close();
  });
});

describe('checkpoint on a WAL file (A44, A43)', () => {
  let dir: string;
  let db: Database.Database;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'mathfacts-wal-'));
    db = openMigratedDb(join(dir, 'mathfacts.db'));
    db.pragma('journal_mode = WAL');
    db.pragma('busy_timeout = 0');
  });
  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('writes the WAL back and truncates it', async () => {
    const repos = createRepos(betterSqliteDriver(db), new FakeWallClock());
    await seed(repos);
    expect(statSync(join(dir, 'mathfacts.db-wal')).size).toBeGreaterThan(0);
    await expect(repos.backup.checkpoint()).resolves.toBe(true);
    expect(statSync(join(dir, 'mathfacts.db-wal')).size).toBe(0);
  });

  it('resolves false while another connection holds a read snapshot', async () => {
    const repos = createRepos(betterSqliteDriver(db), new FakeWallClock());
    await seed(repos);
    const reader = new Database(join(dir, 'mathfacts.db'));
    reader.exec('BEGIN');
    reader.prepare('SELECT COUNT(*) FROM attempt').get();
    await seed2(repos);
    await expect(repos.backup.checkpoint()).resolves.toBe(false);
    reader.exec('COMMIT');
    reader.close();
    await expect(repos.backup.checkpoint()).resolves.toBe(true);
  });

  it('rejects with DB_CHECKPOINT_FAILED only when the pragma fails', async () => {
    const base = betterSqliteDriver(db);
    const failing: SqlDriver = {
      ...base,
      all: async <T>(sql: string, params?: readonly (string | number | null)[]) => {
        if (sql.startsWith('PRAGMA wal_checkpoint')) throw new Error('disk I/O error at /secret/path');
        return base.all<T>(sql, params);
      },
    };
    const repos = createRepos(failing, new FakeWallClock());
    const e = await repos.backup.checkpoint().then(
      () => null,
      (err: unknown) => err,
    );
    expect(isAppError(e) && e.code).toBe('DB_CHECKPOINT_FAILED');
    expect((e as Error).message).toBe('DB_CHECKPOINT_FAILED');
  });
});

/** A second write after the reader's snapshot, so the WAL has frames the reader still needs. */
async function seed2(repos: ReturnType<typeof createRepos>) {
  await repos.settings.set('onboarding_done', true);
}
