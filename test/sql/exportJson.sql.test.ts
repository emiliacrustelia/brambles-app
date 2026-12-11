// JSON export from a fixture database (PLAN §7.5, A21, A43, §14.3): every row is present, only
// whitelisted settings, safe integers, no gate keys, config_key = configKey(config_json), and the
// cache file is written, shared, deleted.
import { backupFileName, exportJson } from '@/db/backup/exportJson';
import { BACKUP_FORMAT, BACKUP_SCHEMA_VERSION, type BackupFileV1 } from '@/db/backup/schema-v1';
import { takeSnapshot } from '@/db/backup/snapshot';
import { createRepos } from '@/db/repos';
import { configKey } from '@/engine/config';
import type { GameConfig, GameSummary } from '@/engine/game/types';
import { attemptRecord } from '../contracts/repos.contract';
import { FakeWallClock } from '../fakes/clock';
import { FakeShare } from '../fakes/platform';
import { betterSqliteDriver } from './driver';
import { openMigratedDb } from './migrate';

const SPRINT: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul', 'add'] };
const VERSUS: GameConfig = { mode: 'versus', focus: 'off', ops: ['sub'], npc: { preset: 'custom', accuracyPct: 60, skipPct: 10, avgSec: 3.5 } };
const NOW = Date.UTC(2026, 11, 11, 9, 30, 15, 123);

async function fixture() {
  const db = openMigratedDb();
  const wallClock = new FakeWallClock();
  wallClock.set(NOW);
  const repos = createRepos(betterSqliteDriver(db), wallClock);
  for (const nickname of ['Maya', 'Noor']) {
    const p = await repos.profiles.create({ nickname, colour: 'slate', glyph: 'circle' });
    if (!p.ok) throw new Error('fixture');
  }
  const profiles = await repos.profiles.list();
  const card = await repos.cards.upsert({ profileId: profiles[0].id, config: SPRINT, configKey: configKey(SPRINT) });
  const ids: number[] = [];
  for (const [profile, config, cardId] of [
    [profiles[0], SPRINT, card.id],
    [profiles[1], VERSUS, null],
  ] as const) {
    const g = await repos.games.start({
      profileId: profile.id,
      cardId,
      config,
      configKey: configKey(config),
      seed: 4_000_000_000,
      rulesVersion: 1,
      appVersion: '0.1.0',
      themeId: 'sunnySquares',
    });
    await repos.attempts.insert(g.id, profile.id, attemptRecord(1));
    await repos.attempts.insert(g.id, profile.id, attemptRecord(2, { outcome: 'wrong', points: -1, givenAnswer: 5 }));
    const summary: GameSummary = { score: 2, gameMs: 1000, pausedMs: 0, npc: null, versusResult: null };
    await repos.games.complete(g.id, summary);
    ids.push(g.id);
  }
  await repos.settings.set('onboarding_done', true);
  await repos.settings.set('last_profile_id', profiles[1].id);
  await repos.settings.set('gate_failures', { misses: 2, lockouts: 1 });
  await repos.settings.set('gate_locked_until', NOW + 30_000);
  await repos.settings.set('restore_in_progress', false);
  return { db, repos, wallClock };
}

function* numbers(v: unknown): Generator<number> {
  if (typeof v === 'number') yield v;
  else if (Array.isArray(v)) for (const x of v) yield* numbers(x);
  else if (v !== null && typeof v === 'object') for (const x of Object.values(v)) yield* numbers(x);
}

describe('JSON export', () => {
  it('contains every row, in id order, and only the whitelisted settings', async () => {
    const { db, repos } = await fixture();
    const file = await takeSnapshot(repos, NOW, '1.2.3');
    const count = (t: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;
    expect(file.format).toBe(BACKUP_FORMAT);
    expect(file.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(file.exportedAt).toBe('2026-12-11T09:30:15Z');
    expect(file.appVersion).toBe('1.2.3');
    expect(file.profiles).toHaveLength(count('profile'));
    expect(file.gameCards).toHaveLength(count('game_card'));
    expect(file.games).toHaveLength(count('game'));
    expect(file.attempts).toHaveLength(count('attempt'));
    expect(file.attempts).toHaveLength(4);
    for (const list of [file.profiles, file.gameCards, file.games, file.attempts]) {
      const ids = list.map((r) => r.id);
      expect(ids).toEqual([...ids].sort((a, b) => a - b));
    }
    expect(Object.keys(file).sort()).toEqual(
      ['appVersion', 'attempts', 'exportedAt', 'format', 'gameCards', 'games', 'profiles', 'schemaVersion', 'settings'],
    );
    expect(file.settings).toEqual({ onboarding_done: true, last_profile_id: file.profiles[1].id });
    const text = JSON.stringify(file);
    for (const key of ['gate_failures', 'gate_locked_until', 'restore_in_progress']) expect(text).not.toContain(key);
    db.close();
  });

  it('row keys are the column names of migration 0001', async () => {
    const { db, repos } = await fixture();
    const file = await takeSnapshot(repos, NOW, '1.0.0');
    const cols = (t: string) =>
      (db.prepare(`SELECT name FROM pragma_table_info('${t}')`).all() as { name: string }[]).map((c) => c.name).sort();
    expect(Object.keys(file.profiles[0]).sort()).toEqual(cols('profile'));
    expect(Object.keys(file.gameCards[0]).sort()).toEqual(cols('game_card'));
    expect(Object.keys(file.games[0]).sort()).toEqual(cols('game'));
    expect(Object.keys(file.attempts[0]).sort()).toEqual(cols('attempt'));
    db.close();
  });

  it('every number is a safe integer and config_key matches configKey(config_json)', async () => {
    const { db, repos } = await fixture();
    const parsed = JSON.parse(JSON.stringify(await takeSnapshot(repos, NOW, '1.0.0'))) as BackupFileV1;
    for (const n of numbers(parsed)) {
      if (n === 3.5) continue; // the custom NPC avgSec inside config_json is the one non-integer
      expect(Number.isSafeInteger(n)).toBe(true);
    }
    for (const row of [...parsed.gameCards, ...parsed.games]) expect(row.config_key).toBe(configKey(row.config_json));
    // A23: the exported score equals the sum of its attempts' points.
    for (const g of parsed.games) {
      const sum = parsed.attempts.filter((a) => a.game_id === g.id).reduce((s, a) => s + a.points, 0);
      expect(g.score).toBe(sum);
    }
    db.close();
  });

  it('writes under the cache folder, shares as JSON, and deletes the file after the sheet closes', async () => {
    const { db, repos, wallClock } = await fixture();
    const share = new FakeShare();
    const seenWhileShared: string[] = [];
    share.shareFile = async (uri, options) => {
      seenWhileShared.push(share.files.get(uri) ?? '');
      share.shared.push({ uri, ...options });
    };
    await exportJson({ repos, share, wallClock, appVersion: '1.0.0' });
    expect(share.shared).toHaveLength(1);
    expect(share.shared[0].uri).toBe('file:///cache/exports/mathfacts-backup-2026-12-11.json');
    expect(share.shared[0].mimeType).toBe('application/json');
    expect((JSON.parse(seenWhileShared[0]) as BackupFileV1).profiles).toHaveLength(2);
    expect(share.files.size).toBe(0);
    expect(backupFileName(NOW)).toBe('mathfacts-backup-2026-12-11.json');
    db.close();
  });

  it('deletes the file when sharing fails, and nothing is written when the write fails', async () => {
    const { db, repos, wallClock } = await fixture();
    const share = new FakeShare();
    share.shareFile = async () => {
      throw new Error('sheet failed');
    };
    await expect(exportJson({ repos, share, wallClock, appVersion: '1.0.0' })).rejects.toMatchObject({ code: 'EXPORT_WRITE_FAILED' });
    expect(share.files.size).toBe(0);

    const unavailable = new FakeShare();
    unavailable.available = false;
    await expect(exportJson({ repos, share: unavailable, wallClock, appVersion: '1.0.0' })).rejects.toMatchObject({
      code: 'EXPORT_WRITE_FAILED',
    });
    expect(unavailable.files.size).toBe(0);

    const failing = new FakeShare();
    failing.failNextWrite = true;
    await expect(exportJson({ repos, share: failing, wallClock, appVersion: '1.0.0' })).rejects.toMatchObject({
      code: 'EXPORT_WRITE_FAILED',
    });
    expect(failing.shared).toHaveLength(0);
    db.close();
  });
});
