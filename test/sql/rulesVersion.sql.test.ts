// RULES_VERSION 2 (PLAN §2.6, §4.6, A29; developer decision 2026-12-13) on better-sqlite3 with
// the real migration SQL, no new migration: a card and games stored under rules version 1 live
// next to version-2 games. The old card still opens and plays (its new games get the r2 key and
// rules_version 2), the same setup reuses it, history lists both, records for the r2 key start at
// "first", and a backup holding both versions validates and restores unchanged.
import { takeSnapshot } from '@/db/backup/snapshot';
import { validateBackup } from '@/db/backup/validateBackup';
import { createRepos } from '@/db/repos';
import { configKey, configKeyAt } from '@/engine/config';
import { RULES_VERSION, type GameConfig, type GameSummary } from '@/engine/game/types';
import { saveCard, startCard } from '@/features/setup/saveAndStart';
import { attemptRecord } from '../contracts/repos.contract';
import { FakeWallClock } from '../fakes/clock';
import { betterSqliteDriver } from './driver';
import { openMigratedDb } from './migrate';

// saveAndStart draws random seeds through expo-crypto; these tests pass a fixed seed.
jest.mock('expo-crypto', () => ({ getRandomValues: (a: Uint32Array) => a }));

const SPRINT: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'gentle', ops: ['add', 'mul'] };
const R1 = configKeyAt(SPRINT, 1);
const summary = (score: number): GameSummary => ({ score, gameMs: 1000, pausedMs: 0, npc: null, versusResult: null });

async function setup() {
  const db = openMigratedDb();
  const wallClock = new FakeWallClock();
  const repos = createRepos(betterSqliteDriver(db), wallClock);
  const res = await repos.profiles.create({ nickname: 'Maya', colour: 'slate', glyph: 'circle' });
  if (!res.ok) throw new Error('fixture');
  const profileId = res.profile.id;
  // What a v0.4 install stored: an r1 card and two completed r1 games on it.
  const card = await repos.cards.upsert({ profileId, config: SPRINT, configKey: R1 });
  for (const score of [9, 12]) {
    wallClock.advance(60_000);
    const g = await repos.games.start({ profileId, cardId: card.id, config: SPRINT, configKey: R1, seed: 1, rulesVersion: 1, appVersion: '0.4.0', themeId: 'sunnySquares' });
    for (let seq = 1; seq <= score / 3; seq++) await repos.attempts.insert(g.id, profileId, attemptRecord(seq));
    await repos.games.complete(g.id, summary(score));
  }
  return { db, repos, wallClock, profileId, card };
}

async function playR2(s: Awaited<ReturnType<typeof setup>>, score: number) {
  s.wallClock.advance(60_000);
  const card = (await s.repos.cards.get(s.card.id))!;
  const started = await startCard(s.repos, card, '0.5.0', 'sunnySquares', 7);
  for (let seq = 1; seq <= score / 3; seq++) await s.repos.attempts.insert(started.gameId, s.profileId, attemptRecord(seq));
  return { started, done: await s.repos.games.complete(started.gameId, summary(score)) };
}

describe('rules version 1 rows next to rules version 2 (developer decision 2026-12-13)', () => {
  it('RULES_VERSION is 2 and the keys differ only in the prefix', () => {
    expect(RULES_VERSION).toBe(2);
    expect(R1).toBe('r1|sprint|d=180|f=gentle|ops=add+mul');
    expect(configKey(SPRINT)).toBe('r2|sprint|d=180|f=gentle|ops=add+mul');
  });

  it('the r1 card plays: its new game gets the r2 key and rules_version 2, and its record starts at "first"', async () => {
    const s = await setup();
    const { started, done } = await playR2(s, 6);
    const g = await s.repos.games.get(started.gameId);
    expect(g).toMatchObject({ cardId: s.card.id, configKey: configKey(SPRINT), rulesVersion: 2 });
    expect(done).toEqual({ score: 6, prevBest: null, recordState: 'first' });
    // the next r2 game compares only with r2 games
    const next = await playR2(s, 3);
    expect(next.done).toEqual({ score: 3, prevBest: 6, recordState: 'none' });
    expect(await s.repos.queries.bestScore(s.profileId, R1)).toBe(12);
    expect(await s.repos.queries.bestScore(s.profileId, configKey(SPRINT))).toBe(6);
  });

  it('saving the same setup reuses the r1 card instead of adding a second one (A2)', async () => {
    const s = await setup();
    const again = await saveCard(s.repos, s.profileId, SPRINT);
    expect(again.id).toBe(s.card.id);
    expect(again.configKey).toBe(R1);
    expect(await s.repos.cards.listForProfile(s.profileId)).toHaveLength(1);
    // a different setup gets a new card with the current key
    const other = await saveCard(s.repos, s.profileId, { ...SPRINT, focus: 'strong' });
    expect(other.configKey).toBe(configKey({ ...SPRINT, focus: 'strong' }));
    expect(await s.repos.cards.listForProfile(s.profileId)).toHaveLength(2);
  });

  it('history lists r1 and r2 games; the running best is per key', async () => {
    const s = await setup();
    await playR2(s, 6);
    const rows = await s.repos.queries.history(s.profileId, 'sprint');
    expect(rows.map((r) => [r.config_key, r.score, r.record_state, r.best_so_far])).toEqual([
      [configKey(SPRINT), 6, 'first', 6],
      [R1, 12, 'new_record', 12],
      [R1, 9, 'first', 9],
    ]);
  });

  it('a backup with r1 and r2 games and the r1 card validates and restores unchanged', async () => {
    const s = await setup();
    await playR2(s, 6);
    const file = await takeSnapshot(s.repos, s.wallClock.now(), '0.5.0');
    expect(file.games.map((g) => g.rules_version)).toEqual([1, 1, 2]);
    const checked = validateBackup(JSON.stringify(file));
    if (!checked.ok) throw new Error(checked.reason);
    const fresh = createRepos(betterSqliteDriver(openMigratedDb()), new FakeWallClock());
    await fresh.backup.replaceAll(checked.rows);
    expect(await takeSnapshot(fresh, s.wallClock.now(), '0.5.0')).toEqual(file);
  });
});
