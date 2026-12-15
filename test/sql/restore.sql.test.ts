// Restore, undo, reset and delete on better-sqlite3 with the real migration SQL (PLAN §7.5, §14.3
// Security "Restore (A41)", §15 P6, T15): the corrupt-file corpus is rejected with the database
// and the undo folder unchanged; undo restores the exact pre-change state inside 24 hours and not
// after; reset keeps the profile and cards; delete cascades; export -> delete all -> restore gives
// identical Q1-Q8 results.
import { takeSnapshot } from '@/db/backup/snapshot';
import { restoreJson, deleteAllData, deleteProfile, resetProgress, undoLastChange, currentUndo, UNDO_TTL_MS, type RestoreDeps } from '@/db/backup/restoreJson';
import { LIMITS, type BackupFileV1 } from '@/db/backup/schema-v1';
import { configKeyAt } from '@/engine/config';
import { RULES_VERSION } from '@/engine/game/types';
import { isAppError } from '@/errors/codes';
import { FakeUndoFiles } from '../fakes/platform';
import { fixture, NOW } from './restoreFixture';

async function setup() {
  const f = await fixture();
  const undoFiles = new FakeUndoFiles();
  const deps: RestoreDeps = { repos: f.repos, undoFiles, wallClock: f.wallClock, appVersion: '0.4.0' };
  return { ...f, undoFiles, deps };
}

const EMPTY_BACKUP = JSON.stringify({
  format: 'mathfacts-backup',
  schemaVersion: 1,
  exportedAt: '2026-12-12T09:30:15Z',
  appVersion: '0.4.0',
  profiles: [],
  gameCards: [],
  games: [],
  attempts: [],
  settings: {},
});

const exported = async (repos: Parameters<typeof takeSnapshot>[0]) => takeSnapshot(repos, NOW, '0.4.0');

describe('corrupt-file corpus (A41): every case is rejected and nothing changes', () => {
  type Mutate = (f: BackupFileV1) => unknown;
  const cases: [string, 'RESTORE_BAD_FORMAT' | 'RESTORE_INVALID_ROWS' | 'RESTORE_NEWER_SCHEMA' | 'RESTORE_TOO_LARGE', Mutate | string][] = [
    ['unknown top-level key', 'RESTORE_BAD_FORMAT', (f) => ({ ...f, extra: 1 })],
    ['wrong format', 'RESTORE_BAD_FORMAT', (f) => ({ ...f, format: 'other' })],
    ['newer schema', 'RESTORE_NEWER_SCHEMA', (f) => ({ ...f, schemaVersion: 2, future: true })],
    ['array at the top', 'RESTORE_BAD_FORMAT', () => []],
    ['unknown row key', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, profiles: [{ ...f.profiles[0], email: 'x' }, ...f.profiles.slice(1)] })],
    ['missing row key', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, profiles: [{ ...f.profiles[0], glyph: undefined }, ...f.profiles.slice(1)] })],
    ['bidi nickname', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, profiles: [{ ...f.profiles[0], nickname: 'Ma‮ya' }, ...f.profiles.slice(1)] })],
    ['zero-width nickname', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, profiles: [{ ...f.profiles[0], nickname: 'Ma​ya' }, ...f.profiles.slice(1)] })],
    ['control character nickname', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, profiles: [{ ...f.profiles[0], nickname: 'Ma\nya' }, ...f.profiles.slice(1)] })],
    ['nickname over 16 characters', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, profiles: [{ ...f.profiles[0], nickname: 'abcdefghijklmnopq' }, ...f.profiles.slice(1)] })],
    ['nickname differing only in case', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, profiles: [f.profiles[0], { ...f.profiles[1], nickname: 'MAYA' }] })],
    ['duplicate profile id', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, profiles: [f.profiles[0], { ...f.profiles[1], id: f.profiles[0].id }] })],
    ['duplicate attempt id', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, attempts: [f.attempts[0], { ...f.attempts[1], id: f.attempts[0].id }, ...f.attempts.slice(2)] })],
    ['duplicate (game, seq)', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, attempts: [f.attempts[0], { ...f.attempts[1], seq: f.attempts[0].seq }, ...f.attempts.slice(2)] })],
    ['attempt of a missing game', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, attempts: [{ ...f.attempts[0], game_id: 9999 }, ...f.attempts.slice(1)] })],
    ['game of a missing profile', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, games: [{ ...f.games[0], profile_id: 9999 }, ...f.games.slice(1)] })],
    ['card of a missing profile', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, gameCards: [{ ...f.gameCards[0], profile_id: 9999 }] })],
    ['score mismatch (A23)', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, games: [{ ...f.games[0], score: 99 }, ...f.games.slice(1)] })],
    ['config_key mismatch', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, games: [{ ...f.games[0], config_key: 'r1|sprint|d=60' }, ...f.games.slice(1)] })],
    // RULES_VERSION 2 (developer decision 2026-12-13): a game's key must be the one of its own
    // rules version, and that version must be one this app knows.
    ['game key from another rules version', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, games: [{ ...f.games[0], config_key: configKeyAt(f.games[0].config_json, 1) }, ...f.games.slice(1)] })],
    ['game rules_version newer than the app', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, games: [{ ...f.games[0], rules_version: RULES_VERSION + 1, config_key: configKeyAt(f.games[0].config_json, RULES_VERSION + 1) }, ...f.games.slice(1)] })],
    ['game rules_version 0', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, games: [{ ...f.games[0], rules_version: 0, config_key: configKeyAt(f.games[0].config_json, 0) }, ...f.games.slice(1)] })],
    ['card key from a newer rules version', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, gameCards: [{ ...f.gameCards[0], config_key: configKeyAt(f.gameCards[0].config_json, RULES_VERSION + 1) }] })],
    ['config_json out of range', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, gameCards: [{ ...f.gameCards[0], config_json: { ...f.gameCards[0].config_json, durationSec: 99999 } }] })],
    ['config_json unknown key', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, gameCards: [{ ...f.gameCards[0], config_json: { ...f.gameCards[0].config_json, evil: 1 } }] })],
    ['mode and config disagree', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, games: [{ ...f.games[0], mode: 'countdown' }, ...f.games.slice(1)] })],
    ['enum outside its CHECK set', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, attempts: [{ ...f.attempts[0], outcome: 'maybe' }, ...f.attempts.slice(1)] })],
    ['points outside 3, 0, -1', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, attempts: [{ ...f.attempts[0], points: 2 }, ...f.attempts.slice(1)] })],
    ['fraction in an integer column', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, attempts: [{ ...f.attempts[0], response_ms: 1.5 }, ...f.attempts.slice(1)] })],
    ['negative id', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, profiles: [{ ...f.profiles[0], id: -1 }, ...f.profiles.slice(1)] })],
    ['unsafe integer', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, games: [{ ...f.games[0], seed: 2 ** 60 }, ...f.games.slice(1)] })],
    ['string for a number', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, games: [{ ...f.games[0], seed: '5' }, ...f.games.slice(1)] })],
    ['div with row 0', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, attempts: [{ ...f.attempts[0], op: 'div', fact_row: 0 }, ...f.attempts.slice(1)] })],
    ['gate keys in settings', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, settings: { onboarding_done: true, gate_failures: { misses: 0, lockouts: 0 } } })],
    ['gate_locked_until in settings', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, settings: { gate_locked_until: 1 } })],
    ['restore_in_progress in settings', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, settings: { restore_in_progress: true } })],
    ['wrong setting type', 'RESTORE_INVALID_ROWS', (f) => ({ ...f, settings: { onboarding_done: 'yes' } })],
    ['nine profiles', 'RESTORE_INVALID_ROWS', (f) => ({
      ...f,
      profiles: Array.from({ length: 9 }, (_, i) => ({ ...f.profiles[0], id: i + 1, nickname: `Kid${i}` })),
      gameCards: [],
      games: [],
      attempts: [],
    })],
    // Raw text cases (not valid JSON, or hostile JSON that JSON.stringify of an object cannot make).
    ['0 bytes', 'RESTORE_BAD_FORMAT', ''],
    ['not JSON', 'RESTORE_BAD_FORMAT', 'hello {'],
    ['truncated JSON', 'RESTORE_BAD_FORMAT', '{"format":"mathfacts-backup","schemaVersion":1,'],
    ['64 MB + 1', 'RESTORE_TOO_LARGE', ' '.repeat(LIMITS.maxFileBytes + 1)],
    ['nesting deeper than 8', 'RESTORE_BAD_FORMAT', `{"format":"mathfacts-backup","schemaVersion":1,"x":${'['.repeat(9)}${']'.repeat(9)}}`],
    ['nesting far deeper than a stack', 'RESTORE_BAD_FORMAT', '['.repeat(200_000)],
    ['1e400', 'RESTORE_INVALID_ROWS', (f) => JSON.stringify(f).replace(/"seed":\d+/, '"seed":1e400')],
    ['__proto__ at the top', 'RESTORE_BAD_FORMAT', (f) => JSON.stringify(f).replace(/^\{/, '{"__proto__":{"polluted":true},')],
    ['__proto__ in a row', 'RESTORE_BAD_FORMAT', (f) => JSON.stringify(f).replace('"nickname"', '"__proto__":{},"nickname"')],
    ['constructor key', 'RESTORE_BAD_FORMAT', (f) => JSON.stringify(f).replace('"nickname"', '"constructor":{},"nickname"')],
    ['prototype key in config_json', 'RESTORE_BAD_FORMAT', (f) => JSON.stringify(f).replace('"focus"', '"prototype":1,"focus"')],
  ];

  it.each(cases)('%s', async (_name, reason, mutate) => {
    const { repos, deps, undoFiles, db } = await setup();
    const before = JSON.stringify(await repos.backup.readAll());
    const good = await exported(repos);
    const out = typeof mutate === 'string' ? mutate : mutate(good);
    const text = typeof out === 'string' ? out : JSON.stringify(out);
    const result = await restoreJson(deps, text);
    expect(result).toEqual({ ok: false, reason });
    expect(JSON.stringify(await repos.backup.readAll())).toBe(before);
    expect(undoFiles.files.size).toBe(0); // validation precedes the snapshot
    expect(await repos.settings.get('restore_in_progress')).toBeNull();
    expect(Object.prototype.hasOwnProperty.call({}, 'polluted')).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(db.pragma('foreign_key_check')).toEqual([]);
    db.close();
  });
});

describe('restore', () => {
  it('restores a valid file in one transaction, keeps gate state, and clears the marker', async () => {
    const { repos, deps, undoFiles, db } = await setup();
    const file = await exported(repos);
    await repos.backup.deleteAll();
    await repos.settings.set('gate_failures', { misses: 1, lockouts: 0 });
    const res = await restoreJson(deps, JSON.stringify(file));
    expect(res).toEqual({ ok: true });
    expect(await exported(repos)).toEqual(file);
    expect(await repos.settings.get('gate_failures')).toEqual({ misses: 1, lockouts: 0 }); // gate state is never imported or touched
    expect(await repos.settings.get('restore_in_progress')).toBeNull();
    expect(undoFiles.files.size).toBe(1);
    db.close();
  });

  it('a gate key smuggled into settings never reaches the database', async () => {
    const { repos, deps, db } = await setup();
    const file = await exported(repos);
    const text = JSON.stringify({ ...file, settings: { ...file.settings, gate_locked_until: NOW + 1e9 } });
    expect((await restoreJson(deps, text)).ok).toBe(false);
    expect(await repos.settings.get('gate_locked_until')).toBeNull();
    db.close();
  });

  it('writes the snapshot first: a failed snapshot stops the restore with the data untouched', async () => {
    const { repos, deps, undoFiles, db } = await setup();
    const file = await exported(repos);
    await repos.backup.resetProfile(1);
    const before = JSON.stringify(await repos.backup.readAll());
    undoFiles.failNextWrite = true;
    const err = await restoreJson(deps, JSON.stringify(file)).catch((e: unknown) => e);
    expect(isAppError(err) && err.code).toBe('UNDO_WRITE_FAILED');
    expect(JSON.stringify(await repos.backup.readAll())).toBe(before);
    expect(await repos.settings.get('restore_in_progress')).toBeNull();
    db.close();
  });

  it('a failure inside replaceAll rolls back, clears the marker and leaves the data as it was', async () => {
    const { repos, deps, db } = await setup();
    const file = await exported(repos);
    const before = JSON.stringify(await repos.backup.readAll());
    // A trigger makes the attempt inserts fail midway, after the profiles and games went in.
    db.exec("CREATE TRIGGER boom BEFORE INSERT ON attempt BEGIN SELECT RAISE(ABORT, 'x'); END");
    const err = await restoreJson(deps, JSON.stringify(file)).catch((e: unknown) => e);
    expect(isAppError(err)).toBe(true);
    db.exec('DROP TRIGGER boom');
    expect(await repos.settings.get('restore_in_progress')).toBeNull();
    expect(JSON.stringify(await repos.backup.readAll())).toBe(before);
    db.close();
  });

  it('a hostile file that passes the validator is still stopped by the schema, with nothing changed', async () => {
    const { repos, db } = await setup();
    const before = JSON.stringify(await repos.backup.readAll());
    const rows = await repos.backup.readAll();
    // A nickname pair the validator's ASCII fold sees as different but the schema would not cannot
    // exist; use a row the validator never sees (rows given straight to the repository).
    await expect(
      repos.backup.replaceAll({ ...rows, attempts: [...rows.attempts, { ...rows.attempts[0] }] }),
    ).rejects.toMatchObject({ code: 'DB_INTEGRITY' });
    expect(JSON.stringify(await repos.backup.readAll())).toBe(before);
    db.close();
  });
});

describe('undo (A39)', () => {
  it('Delete all, then Undo restores the exact pre-change state, including settings', async () => {
    const { repos, deps, db, undoFiles } = await setup();
    const before = await exported(repos);
    await deleteAllData(deps);
    expect(await repos.profiles.list()).toHaveLength(0);
    expect(await repos.settings.get('onboarding_done')).toBeNull();
    expect(await repos.settings.get('gate_failures')).toBeNull(); // every setting is cleared
    expect(undoFiles.files.size).toBe(1);
    expect(await undoLastChange(deps)).toEqual({ ok: true });
    expect(await exported(repos)).toEqual(before);
    expect(undoFiles.files.size).toBe(0); // gone once used
    expect(await undoLastChange(deps)).toEqual({ ok: false, reason: 'none' });
    db.close();
  });

  it.each([
    ['Reset', (d: RestoreDeps, id: number) => resetProgress(d, id)],
    ['Delete profile', (d: RestoreDeps, id: number) => deleteProfile(d, id)],
    ['Restore', async (d: RestoreDeps) => void (await restoreJson(d, EMPTY_BACKUP))],
  ])('%s is undone to the exact earlier state', async (_n, act) => {
    const { repos, deps, db, profiles } = await setup();
    const before = await exported(repos);
    await act(deps, profiles[0].id);
    expect(await exported(repos)).not.toEqual(before);
    expect(await undoLastChange(deps)).toEqual({ ok: true });
    expect(await exported(repos)).toEqual(before);
    db.close();
  });

  it('is offered for 24 hours and gone after, with the file deleted (fake clock)', async () => {
    const { repos, deps, wallClock, undoFiles, db, profiles } = await setup();
    await resetProgress(deps, profiles[0].id);
    wallClock.set(NOW + UNDO_TTL_MS); // exactly 24 h: still there
    expect(await currentUndo(deps)).not.toBeNull();
    wallClock.set(NOW + UNDO_TTL_MS + 1);
    expect(await currentUndo(deps)).toBeNull();
    expect(undoFiles.files.size).toBe(0);
    expect(await undoLastChange(deps)).toEqual({ ok: false, reason: 'none' });
    expect((await repos.queries.lifetimeTotals(profiles[0].id)).length).toBe(0);
    db.close();
  });

  it('a clock moved back does not expire the snapshot (negative age counts as 0)', async () => {
    const { deps, wallClock, db, profiles } = await setup();
    await resetProgress(deps, profiles[0].id);
    wallClock.set(NOW - 5 * UNDO_TTL_MS);
    expect(await currentUndo(deps)).not.toBeNull();
    db.close();
  });

  it('the next snapshot replaces the last (at most one file)', async () => {
    const { deps, wallClock, undoFiles, db, profiles } = await setup();
    await resetProgress(deps, profiles[0].id);
    wallClock.set(NOW + 1000);
    await resetProgress(deps, profiles[1].id);
    expect(undoFiles.files.size).toBe(1);
    expect((await undoFiles.latest())?.createdAt).toBe(NOW + 1000);
    db.close();
  });

  it('a tampered snapshot is validated like any restore file and changes nothing', async () => {
    const { repos, deps, undoFiles, db, profiles } = await setup();
    await resetProgress(deps, profiles[0].id);
    const latest = (await undoFiles.latest())!;
    undoFiles.files.set(latest.uri, JSON.stringify({ ...JSON.parse(undoFiles.files.get(latest.uri)!), settings: { gate_failures: 1 } }));
    const before = JSON.stringify(await repos.backup.readAll());
    expect(await undoLastChange(deps)).toEqual({ ok: false, reason: 'RESTORE_INVALID_ROWS' });
    expect(JSON.stringify(await repos.backup.readAll())).toBe(before);
    db.close();
  });

  it('safe mode may use a snapshot older than 24 hours (ignoreExpiry)', async () => {
    const { repos, deps, wallClock, db, profiles } = await setup();
    const before = await exported(repos);
    await resetProgress(deps, profiles[0].id);
    wallClock.set(NOW + 3 * UNDO_TTL_MS);
    expect(await undoLastChange(deps, { ignoreExpiry: true })).toEqual({ ok: true });
    expect(await exported(repos)).toEqual(before);
    db.close();
  });
});

describe('reset, delete profile, delete all', () => {
  it('reset keeps the profile, its cards and last_played_at, and removes only its games and attempts', async () => {
    const { repos, deps, db, profiles } = await setup();
    const cardsBefore = await repos.cards.listForProfile(profiles[0].id);
    expect(cardsBefore[0].lastPlayedAt).not.toBeNull();
    const otherGames = (await repos.backup.counts(profiles[1].id)).games;
    await resetProgress(deps, profiles[0].id);
    expect(await repos.profiles.get(profiles[0].id)).toEqual(profiles[0]);
    expect(await repos.cards.listForProfile(profiles[0].id)).toEqual(cardsBefore);
    expect(await repos.backup.counts(profiles[0].id)).toEqual({ profiles: 1, games: 0, attempts: 0 });
    expect((await repos.backup.counts(profiles[1].id)).games).toBe(otherGames);
    expect(await repos.settings.get('onboarding_done')).toBe(true);
    db.close();
  });

  it('delete profile cascades to its cards, games and attempts and leaves the others', async () => {
    const { repos, deps, db, profiles } = await setup();
    await deleteProfile(deps, profiles[0].id);
    const count = (t: string, where = '') => (db.prepare(`SELECT COUNT(*) AS n FROM ${t} ${where}`).get() as { n: number }).n;
    expect(count('profile')).toBe(1);
    expect(count('game_card')).toBe(0);
    expect(count('game', `WHERE profile_id = ${profiles[0].id}`)).toBe(0);
    expect(count('attempt', `WHERE profile_id = ${profiles[0].id}`)).toBe(0);
    expect(count('game')).toBe(1);
    expect(count('attempt')).toBe(3);
    expect(await repos.profiles.get(profiles[1].id)).not.toBeNull();
    db.close();
  });

  it('delete all empties every table and every setting, clears diagnostics, keeps the undo file', async () => {
    const { repos, deps, db, undoFiles } = await setup();
    const clearDiagnostics = jest.fn(async () => undefined);
    await deleteAllData({ ...deps, clearDiagnostics });
    for (const t of ['profile', 'game_card', 'game', 'attempt', 'app_setting']) {
      expect((db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n).toBe(0);
    }
    expect(clearDiagnostics).toHaveBeenCalledTimes(1);
    expect(undoFiles.files.size).toBe(1);
    expect(await repos.settings.get('restore_in_progress')).toBeNull();
    db.close();
  });

  it('an undo snapshot that cannot be written stops every destructive action before it runs', async () => {
    const { repos, deps, db, undoFiles, profiles } = await setup();
    const before = JSON.stringify(await repos.backup.readAll());
    for (const act of [
      () => resetProgress(deps, profiles[0].id),
      () => deleteProfile(deps, profiles[0].id),
      () => deleteAllData(deps),
    ]) {
      undoFiles.failNextWrite = true;
      await expect(act()).rejects.toMatchObject({ code: 'UNDO_WRITE_FAILED' });
    }
    expect(JSON.stringify(await repos.backup.readAll())).toBe(before);
    db.close();
  });
});

describe('export -> delete all -> restore (PLAN §15 P6)', () => {
  it('gives identical Q1-Q8 results on the fixture', async () => {
    const { repos, deps, db, profiles } = await setup();
    const games = (await repos.backup.readAll()).games;
    const readQueries = async () => ({
      q1: await Promise.all(games.map((g) => repos.queries.resultsSummary(g.id))),
      q2: await Promise.all(games.map((g) => repos.queries.timeHistogram(g.id, 1000, 12))),
      q3: await Promise.all(games.map((g) => repos.queries.slowest(g.id))),
      q4: await Promise.all(games.map((g) => repos.queries.misses(g.id))),
      q5: await Promise.all(games.map((g) => repos.queries.previousBest(g.profileId, g.configKey, g.id))),
      q6: await Promise.all(profiles.flatMap((p) => (['sprint', 'countdown', 'versus'] as const).map((m) => repos.queries.history(p.id, m)))),
      q7: await Promise.all(profiles.map((p) => repos.queries.lifetimeTotals(p.id))),
      q8: await Promise.all(profiles.flatMap((p) => (['add', 'sub', 'mul', 'div'] as const).map((op) => repos.queries.familiarity(p.id, op)))),
    });
    const before = await readQueries();
    expect(before.q1.flat().length).toBeGreaterThan(0);
    const text = JSON.stringify(await exported(repos));
    await deleteAllData(deps);
    expect(await restoreJson(deps, text)).toEqual({ ok: true });
    expect(await readQueries()).toEqual(before);
    expect(JSON.stringify(await exported(repos))).toBe(text);
    db.close();
  });
});
