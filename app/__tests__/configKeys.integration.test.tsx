// Integration (i2-06): a Gentle game, an Off game and a Custom Versus game each get their own card,
// config key and records (§2.6, A2, A13), through the real repositories over better-sqlite3 with the
// app's migration SQL. Records compare only within the same config key, so practice focus and the
// custom opponent's values never mix scores.
import type Database from 'better-sqlite3';
import { FakeWallClock } from '../../test/fakes/clock';
import { attemptRecord } from '../../test/contracts/repos.contract';
import { betterSqliteDriver } from '../../test/sql/driver';
import { openMigratedDb } from '../../test/sql/migrate';
import { createRepos } from '@/db/repos';
import type { Repos } from '@/db/types';
import type { GameConfig, GameSummary } from '@/engine/game/types';
import { saveCard, startCard } from '@/features/setup/saveAndStart';
import { DEFAULT_SETUP, toConfig } from '@/features/setup/setupConfig';

let db: Database.Database;
let repos: Repos;
let profileId: number;

const GENTLE: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'gentle', ops: ['mul'] };
const OFF: GameConfig = { ...GENTLE, focus: 'off' };
const CUSTOM: GameConfig = {
  mode: 'versus',
  npc: { preset: 'custom', accuracyPct: 90, skipPct: 20, avgSec: 2.5 },
  focus: 'gentle',
  ops: ['mul'],
};
const CUSTOM_OTHER: GameConfig = { ...CUSTOM, npc: { preset: 'custom', accuracyPct: 90, skipPct: 20, avgSec: 3 } };

beforeEach(async () => {
  db = openMigratedDb();
  const wallClock = new FakeWallClock();
  wallClock.set(1_800_000_000_000);
  repos = createRepos(betterSqliteDriver(db), wallClock);
  const res = await repos.profiles.create({ nickname: 'Tester', colour: 'slate', glyph: 'circle' });
  if (!res.ok) throw new Error('fixture');
  profileId = res.profile.id;
});

afterEach(() => db.close());

/** Plays one game for the card: `rights` right answers then `wrongs` wrong ones, then completes it. */
async function play(config: GameConfig, rights: number, wrongs: number) {
  const card = await saveCard(repos, profileId, config);
  const started = await startCard(repos, card, '0.2.0', 'sunnySquares', 7);
  let seq = 0;
  for (let i = 0; i < rights; i++) await repos.attempts.insert(started.gameId, profileId, attemptRecord(++seq));
  for (let i = 0; i < wrongs; i++)
    await repos.attempts.insert(started.gameId, profileId, attemptRecord(++seq, { outcome: 'wrong', givenAnswer: 54, points: -1 }));
  const score = 3 * rights - wrongs;
  const versus = config.mode === 'versus';
  const summary: GameSummary = {
    score,
    gameMs: 1000,
    pausedMs: 0,
    npc: versus ? { score: 4, right: 2, wrong: 2, skipped: 0 } : null,
    versusResult: versus ? (score > 4 ? 'win' : score < 4 ? 'loss' : 'tie') : null,
  };
  const done = await repos.games.complete(started.gameId, summary);
  return { card, started, done };
}

describe('config keys and records per setup (i2-06)', () => {
  it('Gentle, Off and Custom Versus get distinct cards and config keys', async () => {
    const keys = [GENTLE, OFF, CUSTOM, CUSTOM_OTHER].map(async (c) => (await saveCard(repos, profileId, c)).configKey);
    const [gentle, off, custom, customOther] = await Promise.all(keys);
    expect(gentle).toBe('r1|sprint|d=180|f=gentle|ops=mul');
    expect(off).toBe('r1|sprint|d=180|f=off|ops=mul');
    expect(custom).toBe('r1|versus|d=300|npc=custom:acc=90,skip=20,avg=2.5|f=gentle|ops=mul');
    expect(customOther).toBe('r1|versus|d=300|npc=custom:acc=90,skip=20,avg=3.0|f=gentle|ops=mul');
    expect(new Set([gentle, off, custom, customOther]).size).toBe(4);
    expect(db.prepare('SELECT COUNT(*) AS n FROM game_card').get()).toEqual({ n: 4 });
    // Saving an identical setup reuses its card (A2).
    await saveCard(repos, profileId, { ...CUSTOM, npc: { preset: 'custom', accuracyPct: 90, skipPct: 20, avgSec: 2.5 } });
    expect(db.prepare('SELECT COUNT(*) AS n FROM game_card').get()).toEqual({ n: 4 });
  });

  it('new cards from the setup form default to Gentle; Off stays a separate setup', () => {
    expect(toConfig(DEFAULT_SETUP).focus).toBe('gentle');
  });

  it('records compare only within the same config key', async () => {
    const g1 = await play(GENTLE, 3, 0); // 9
    const o1 = await play(OFF, 1, 0); // 3: first for Off, not compared with Gentle's 9
    const c1 = await play(CUSTOM, 2, 0); // 6
    expect([g1.done.recordState, o1.done.recordState, c1.done.recordState]).toEqual(['first', 'first', 'first']);

    const o2 = await play(OFF, 2, 0); // 6 beats Off's 3 although Gentle's best is 9
    expect(o2.done).toMatchObject({ prevBest: 3, recordState: 'new_record' });
    const g2 = await play(GENTLE, 2, 0); // 6 is below Gentle's 9
    expect(g2.done).toMatchObject({ prevBest: 9, recordState: 'none' });
    const cOther = await play(CUSTOM_OTHER, 1, 0); // different custom values: its own first record
    expect(cOther.done).toMatchObject({ prevBest: null, recordState: 'first' });
    const c2 = await play(CUSTOM, 2, 0); // matches 6 for the same custom values
    expect(c2.done).toMatchObject({ prevBest: 6, recordState: 'matched' });

    const rows = db
      .prepare(
        `SELECT config_key AS key, COUNT(*) AS games, MAX(score) AS best FROM game
         WHERE status = 'completed' GROUP BY config_key ORDER BY config_key`,
      )
      .all();
    expect(rows).toEqual([
      { key: 'r1|sprint|d=180|f=gentle|ops=mul', games: 2, best: 9 },
      { key: 'r1|sprint|d=180|f=off|ops=mul', games: 2, best: 6 },
      { key: 'r1|versus|d=300|npc=custom:acc=90,skip=20,avg=2.5|f=gentle|ops=mul', games: 2, best: 6 },
      { key: 'r1|versus|d=300|npc=custom:acc=90,skip=20,avg=3.0|f=gentle|ops=mul', games: 1, best: 3 },
    ]);
    // Each game's attempts belong to it, and the A23 invariant holds.
    expect(
      db
        .prepare(
          `SELECT COUNT(*) AS n FROM game g WHERE g.status = 'completed'
           AND g.score <> (SELECT COALESCE(SUM(points), 0) FROM attempt WHERE game_id = g.id)`,
        )
        .get(),
    ).toEqual({ n: 0 });
  });

  it('the Gentle game loads a fact-stats snapshot for its operations; Off loads none (§4.8)', async () => {
    await play(GENTLE, 3, 1);
    const gentle = await startCard(repos, await saveCard(repos, profileId, GENTLE), '0.2.0', 'sunnySquares', 8);
    expect(Object.keys(gentle.stats.byOp)).toEqual(['mul']);
    expect(gentle.stats.byOp.mul?.facts.length).toBe(4);
    expect(gentle.stats.startedAt).toBe(gentle.startedAt);
    const off = await startCard(repos, await saveCard(repos, profileId, OFF), '0.2.0', 'sunnySquares', 9);
    expect(off.stats.byOp).toEqual({});
  });
});
