// Q8 on real SQLite (PLAN §7.3, §14.3): odd and even medians, the last-10 window, abandoned games,
// profile isolation. The C5 contract suite also covers the window and abandoned games.
import { createRepos } from '@/db/repos';
import type { GameConfig, Outcome } from '@/engine/game/types';
import { FakeWallClock } from '../fakes/clock';
import { attemptRecord } from '../contracts/repos.contract';
import { betterSqliteDriver } from './driver';
import { openMigratedDb } from './migrate';

const CONFIG: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul'] };

function setup() {
  const db = openMigratedDb();
  return createRepos(betterSqliteDriver(db), new FakeWallClock());
}
type R = ReturnType<typeof setup>;

async function profileWithGame(repos: R, nickname: string) {
  const res = await repos.profiles.create({ nickname, colour: 'slate', glyph: 'circle' });
  if (!res.ok) throw new Error('fixture');
  const g = await repos.games.start({
    profileId: res.profile.id, cardId: null, config: CONFIG, configKey: 'k', seed: 1,
    rulesVersion: 1, appVersion: '0.1.0', themeId: 'sunnySquares',
  });
  return { profileId: res.profile.id, gameId: g.id };
}

let seq = 0;
async function add(repos: R, p: { profileId: number; gameId: number }, outcome: Outcome, ms: number) {
  await repos.attempts.insert(
    p.gameId,
    p.profileId,
    attemptRecord(++seq, {
      outcome,
      responseMs: ms,
      givenAnswer: outcome === 'right' ? 56 : null,
      points: outcome === 'right' ? 3 : 0,
    }),
  );
}
const cell78 = async (repos: R, profileId: number) =>
  (await repos.queries.familiarity(profileId, 'mul')).find((r) => r.fact_row === 7 && r.fact_col === 8);

describe('Q8 familiarity median', () => {
  it('odd count of rights: the middle time', async () => {
    const repos = setup();
    const p = await profileWithGame(repos, 'Ana');
    for (const ms of [9000, 1000, 5000]) await add(repos, p, 'right', ms);
    expect(await cell78(repos, p.profileId)).toEqual({ fact_row: 7, fact_col: 8, n: 3, n_right: 3, median_ms: 5000 });
  });

  it('even count of rights: the mean of the two middle times; misses are not in the median', async () => {
    const repos = setup();
    const p = await profileWithGame(repos, 'Ana');
    for (const ms of [1000, 2000, 4000, 9000]) await add(repos, p, 'right', ms);
    await add(repos, p, 'timed_out', 100);
    expect(await cell78(repos, p.profileId)).toEqual({ fact_row: 7, fact_col: 8, n: 5, n_right: 4, median_ms: 3000 });
  });

  it('ignores attempts older than the last 10', async () => {
    const repos = setup();
    const p = await profileWithGame(repos, 'Ana');
    for (let i = 0; i < 5; i++) await add(repos, p, 'wrong', 100);
    for (let i = 0; i < 10; i++) await add(repos, p, 'right', 2000);
    expect(await cell78(repos, p.profileId)).toMatchObject({ n: 10, n_right: 10, median_ms: 2000 });
  });

  it('counts attempts from abandoned games', async () => {
    const repos = setup();
    const p = await profileWithGame(repos, 'Ana');
    for (let i = 0; i < 3; i++) await add(repos, p, 'right', 1500);
    await repos.games.abandon(p.gameId, 'user');
    expect(await cell78(repos, p.profileId)).toMatchObject({ n: 3, median_ms: 1500 });
  });

  it('keeps profiles apart', async () => {
    const repos = setup();
    const a = await profileWithGame(repos, 'Ana');
    const b = await profileWithGame(repos, 'Ben');
    for (let i = 0; i < 3; i++) await add(repos, a, 'right', 1000);
    await add(repos, b, 'wrong', 7000);
    expect(await cell78(repos, a.profileId)).toMatchObject({ n: 3, n_right: 3 });
    expect(await cell78(repos, b.profileId)).toMatchObject({ n: 1, n_right: 0, median_ms: null });
    expect(await repos.queries.factRows(b.profileId, 'mul')).toHaveLength(1);
  });
});
