// CSV export from a fixture database (PLAN §7.5, A43): one row per attempt, ordered by attempt id,
// matching the attempt table, with the profile nickname and game context repeated.
import { buildAttemptsCsv, CSV_BOM, CSV_COLUMNS } from '@/db/backup/exportCsv';
import { createRepos } from '@/db/repos';
import { configKey } from '@/engine/config';
import type { GameConfig, GameSummary } from '@/engine/game/types';
import { attemptRecord } from '../contracts/repos.contract';
import { parseCsv } from '../csv/rfc4180';
import { FakeWallClock } from '../fakes/clock';
import { betterSqliteDriver } from './driver';
import { openMigratedDb } from './migrate';

const SPRINT: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul', 'add'] };
const NOW = Date.UTC(2026, 11, 11, 9, 30, 15, 123);

describe('CSV export from SQLite', () => {
  it('has one row per attempt with the game context', async () => {
    const db = openMigratedDb();
    const wallClock = new FakeWallClock();
    wallClock.set(NOW);
    const repos = createRepos(betterSqliteDriver(db), wallClock);
    const p = await repos.profiles.create({ nickname: 'Maya', colour: 'slate', glyph: 'circle' });
    if (!p.ok) throw new Error('fixture');
    const g = await repos.games.start({
      profileId: p.profile.id,
      cardId: null,
      config: SPRINT,
      configKey: configKey(SPRINT),
      seed: 1,
      rulesVersion: 1,
      appVersion: '0.1.0',
      themeId: 'sunnySquares',
    });
    await repos.attempts.insert(g.id, p.profile.id, attemptRecord(1));
    await repos.attempts.insert(g.id, p.profile.id, attemptRecord(2, { outcome: 'wrong', points: -1, givenAnswer: 5 }));
    const summary: GameSummary = { score: 2, gameMs: 1000, pausedMs: 0, npc: null, versusResult: null };
    await repos.games.complete(g.id, summary);

    const parsed = parseCsv(buildAttemptsCsv(await repos.backup.readAll()).slice(CSV_BOM.length));
    const count = (db.prepare('SELECT COUNT(*) AS n FROM attempt').get() as { n: number }).n;
    expect(parsed).toHaveLength(count + 1);
    const col = (r: string[], name: (typeof CSV_COLUMNS)[number]) => r[CSV_COLUMNS.indexOf(name)];
    expect(col(parsed[1], 'profile')).toBe('Maya');
    expect(col(parsed[1], 'game_id')).toBe(String(g.id));
    expect(col(parsed[1], 'mode')).toBe('sprint');
    expect(col(parsed[1], 'config_key')).toBe(configKey(SPRINT));
    expect(col(parsed[1], 'outcome')).toBe('right');
    expect(col(parsed[2], 'points')).toBe('-1');
    expect(col(parsed[2], 'given_answer')).toBe('5');
    expect(parsed.slice(1).map((r) => col(r, 'seq'))).toEqual(['1', '2']);
    db.close();
  });
});
