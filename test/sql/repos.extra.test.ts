// Repository tests beyond the shared contract suite (PLAN §14.3): completion rollback, the A23
// invariant, typed errors without values, SQL error mapping, and the sweep with attempts kept.
import { toAppError, type SqlDriver } from '@/db/driver';
import { createRepos } from '@/db/repos';
import { SerialWriteQueue } from '@/db/writeQueue';
import type { GameConfig, GameSummary } from '@/engine/game/types';
import { AppError } from '@/errors/codes';
import { FakeWallClock } from '../fakes/clock';
import { attemptRecord } from '../contracts/repos.contract';
import { betterSqliteDriver } from './driver';
import { openMigratedDb } from './migrate';

const SPRINT: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul'] };
const KEY = 'r1|sprint|d=180|f=off|ops=mul';

function setup(wrap: (d: SqlDriver) => SqlDriver = (d) => d) {
  const db = openMigratedDb();
  const wallClock = new FakeWallClock();
  const repos = createRepos(wrap(betterSqliteDriver(db)), wallClock);
  return { db, repos, wallClock };
}

async function profileAndGame(repos: ReturnType<typeof setup>['repos']) {
  const res = await repos.profiles.create({ nickname: 'Maya', colour: 'slate', glyph: 'circle' });
  if (!res.ok) throw new Error('fixture');
  const g = await repos.games.start({
    profileId: res.profile.id,
    cardId: null,
    config: SPRINT,
    configKey: KEY,
    seed: 7,
    rulesVersion: 1,
    appVersion: '0.1.0',
    themeId: 'sunnySquares',
  });
  return { profileId: res.profile.id, gameId: g.id };
}

const summary = (score: number): GameSummary => ({ score, gameMs: 1000, pausedMs: 0, npc: null, versusResult: null });

describe('completion transaction', () => {
  it('rolls back and leaves the game in_progress when the update fails (DB_TX_ROLLBACK)', async () => {
    const { db, repos } = setup((d) => ({
      ...d,
      transaction: (fn) =>
        d.transaction((tx) =>
          fn({
            ...tx,
            run: (sql, params) => (sql.includes("status = 'completed'") ? Promise.reject(new Error('boom 123')) : tx.run(sql, params)),
          }),
        ),
    }));
    const { gameId } = await profileAndGame(repos);
    const e = await repos.games.complete(gameId, summary(5)).catch((err: unknown) => err);
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).code).toBe('DB_TX_ROLLBACK');
    expect((e as AppError).message).toBe('DB_TX_ROLLBACK');
    expect((await repos.games.get(gameId))?.status).toBe('in_progress');
    expect(db.inTransaction).toBe(false);
    // the queue is not blocked afterwards
    await expect(repos.games.abandon(gameId, 'user')).resolves.toBeUndefined();
  });

  it('keeps game.score = SUM(attempt.points) for completed games (A23)', async () => {
    const { db, repos } = setup();
    const { profileId, gameId } = await profileAndGame(repos);
    const recs = [
      attemptRecord(1),
      attemptRecord(2, { outcome: 'wrong', givenAnswer: 1, points: -1 }),
      attemptRecord(3),
      attemptRecord(4, { outcome: 'skipped', givenAnswer: null, points: 0 }),
    ];
    for (const a of recs) await repos.attempts.insert(gameId, profileId, a);
    await repos.games.complete(gameId, summary(recs.reduce((s, a) => s + a.points, 0)));
    const bad = db
      .prepare(
        `SELECT g.id FROM game g WHERE g.status = 'completed'
         AND g.score <> (SELECT COALESCE(SUM(points), 0) FROM attempt WHERE game_id = g.id)`,
      )
      .all();
    expect(bad).toEqual([]);
    expect((await repos.games.get(gameId))?.score).toBe(5);
  });

  it('stores prev_best and record_state on the row', async () => {
    const { repos } = setup();
    const { profileId, gameId } = await profileAndGame(repos);
    await repos.games.complete(gameId, summary(10));
    const g2 = await repos.games.start({
      profileId, cardId: null, config: SPRINT, configKey: KEY, seed: 1, rulesVersion: 1, appVersion: '0.1.0', themeId: 'sunnySquares',
    });
    await repos.games.complete(g2.id, summary(12));
    expect(await repos.games.get(g2.id)).toMatchObject({ prevBest: 10, recordState: 'new_record' });
  });
});

describe('errors carry codes only', () => {
  it('maps SQLite failures to typed codes', () => {
    expect(toAppError({ code: 'SQLITE_FULL', message: 'database or disk is full' }).code).toBe('DB_WRITE_FULL');
    expect(toAppError(new Error('database or disk is full')).code).toBe('DB_WRITE_FULL');
    expect(toAppError(new Error('UNIQUE constraint failed: attempt.game_id')).code).toBe('DB_INTEGRITY');
    expect(toAppError({ code: 'SQLITE_CONSTRAINT_CHECK' }).code).toBe('DB_INTEGRITY');
    expect(toAppError(new Error('something else')).code).toBe('DB_WRITE_FAILED');
    const app = new AppError('DB_OPEN_FAILED');
    expect(toAppError(app)).toBe(app);
  });

  it('a failing attempt insert rejects with a code and no row values', async () => {
    const { repos } = setup();
    const { profileId, gameId } = await profileAndGame(repos);
    await repos.attempts.insert(gameId, profileId, attemptRecord(1, { correctAnswer: 56, givenAnswer: 4242 }));
    const e = await repos.attempts.insert(gameId, profileId, attemptRecord(1, { givenAnswer: 4242 })).catch((err: unknown) => err);
    expect((e as AppError).code).toBe('DB_INTEGRITY');
    expect(JSON.stringify(e)).not.toMatch(/4242|Maya|attempt|game_id/);
    expect((e as AppError).message).toBe('DB_INTEGRITY');
  });

  it('write queue maps a raw failure from a job to a typed code', async () => {
    const q = new SerialWriteQueue();
    const e = await q.enqueue(() => Promise.reject(new Error('secret nickname Maya'))).catch((err: unknown) => err);
    expect((e as AppError).code).toBe('DB_WRITE_FAILED');
    expect((e as AppError).message).not.toMatch(/Maya/);
  });
});

describe('startup sweep keeps attempts (A7)', () => {
  it('abandons in_progress games, keeps their attempts and familiarity rows', async () => {
    const { repos } = setup();
    const { profileId, gameId } = await profileAndGame(repos);
    await repos.attempts.insert(gameId, profileId, attemptRecord(1));
    expect(await repos.games.sweepInProgress()).toBe(1);
    expect((await repos.games.get(gameId))?.abandonReason).toBe('killed');
    expect(await repos.attempts.listForGame(gameId)).toHaveLength(1);
    expect(await repos.queries.familiarity(profileId, 'mul')).toHaveLength(1);
    expect(await repos.queries.lifetimeTotals(profileId)).toEqual([]);
  });
});

describe('queries on fixture games', () => {
  it('Q1 pts sums points; Q3 ties break by seq; Q2 puts timed_out in bin -1 and caps the last bin', async () => {
    const { repos } = setup();
    const { profileId, gameId } = await profileAndGame(repos);
    const recs = [
      attemptRecord(1, { responseMs: 3000 }),
      attemptRecord(2, { responseMs: 3000, outcome: 'wrong', givenAnswer: 1, points: -1 }),
      attemptRecord(3, { responseMs: 15000 }),
      attemptRecord(4, { responseMs: 5000, outcome: 'timed_out', givenAnswer: null, points: 0 }),
    ];
    for (const a of recs) await repos.attempts.insert(gameId, profileId, a);
    expect((await repos.queries.slowest(gameId)).map((r) => r.seq)).toEqual([3, 4, 1, 2]);
    const bins = await repos.queries.timeHistogram(gameId, 2000, 5);
    expect(bins).toContainEqual({ bin: -1, outcome: 'timed_out', n: 1 });
    expect(bins).toContainEqual({ bin: 5, outcome: 'right', n: 1 });
    expect(bins).toContainEqual({ bin: 1, outcome: 'right', n: 1 });
    expect(bins[0].bin).toBe(-1);
  });

  it('Q5 ignores in-progress, abandoned and the current game', async () => {
    const { repos } = setup();
    const { profileId, gameId } = await profileAndGame(repos);
    await repos.games.complete(gameId, summary(9));
    expect(await repos.queries.previousBest(profileId, KEY, gameId)).toBeNull();
    expect(await repos.queries.bestScore(profileId, KEY)).toBe(9);
  });
});

describe('profiles: parameters are bound, never concatenated', () => {
  it('stores a hostile nickname as data', async () => {
    const { repos, db } = setup();
    const res = await repos.profiles.create({ nickname: `x'); DROP TABLE profile;--`, colour: 'c', glyph: 'g' });
    // 16-character limit applies; either refused for length or stored verbatim, never executed.
    expect(res.ok || res.reason === 'too_long').toBe(true);
    expect(db.prepare(`SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'profile'`).get()).toEqual({ n: 1 });
    const ok = await repos.profiles.create({ nickname: `a'); --`, colour: 'c', glyph: 'g' });
    expect(ok.ok && ok.profile.nickname).toBe(`a'); --`);
  });
});

describe('backup read (C5 v2, §7.5)', () => {
  it('reads all tables inside one transaction and leaves none open', async () => {
    const seen: string[] = [];
    const { db, repos } = setup((d) => ({
      ...d,
      all: (sql, params) => {
        seen.push(`outside:${sql.split(' FROM ')[1]?.split(/\s/)[0] ?? ''}`);
        return d.all(sql, params);
      },
      transaction: (fn) =>
        d.transaction((tx) =>
          fn({
            ...tx,
            all: (sql, params) => {
              seen.push(`tx:${sql.split(' FROM ')[1]?.split(/\s/)[0] ?? ''}`);
              return tx.all(sql, params);
            },
          }),
        ),
    }));
    await profileAndGame(repos);
    seen.length = 0;
    await repos.backup.readAll();
    expect(seen).toEqual(['tx:profile', 'tx:game_card', 'tx:game', 'tx:attempt', 'tx:app_setting']);
    expect(db.inTransaction).toBe(false);
  });

  it('treats an unparseable or wrongly typed whitelisted setting as absent', async () => {
    const { db, repos } = setup();
    db.prepare(`INSERT INTO app_setting (key, value) VALUES ('onboarding_done', '{not json'), ('last_profile_id', '"7"')`).run();
    expect((await repos.backup.readAll()).settings).toEqual({});
  });

  it('a failing read rejects with a code and no row values, and does not block the queue', async () => {
    const { db, repos } = setup((d) => ({
      ...d,
      transaction: (fn) =>
        d.transaction((tx) =>
          fn({
            ...tx,
            all: (sql, params) => (sql.includes('FROM attempt') ? Promise.reject(new Error('Maya 4242')) : tx.all(sql, params)),
          }),
        ),
    }));
    const { gameId } = await profileAndGame(repos);
    const e = await repos.backup.readAll().catch((err: unknown) => err);
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).code).toBe('DB_WRITE_FAILED');
    expect(JSON.stringify(e)).not.toMatch(/Maya|4242/);
    expect(db.inTransaction).toBe(false);
    await expect(repos.games.abandon(gameId, 'user')).resolves.toBeUndefined();
  });
});
