// Chart queries on real SQLite (PLAN §7.3): Q2 time bins at the edges, "ran out" bin -1, and Q7
// lifetime totals across games and profiles. Bin rules live in src/engine/histogram.ts.
import { createRepos } from '@/db/repos';
import type { AttemptRecord, GameConfig, Outcome } from '@/engine/game/types';
import { buildHistogram, histogramSpec } from '@/engine/histogram';
import { FakeWallClock } from '../fakes/clock';
import { attemptRecord } from '../contracts/repos.contract';
import { betterSqliteDriver } from './driver';
import { openMigratedDb } from './migrate';

const SPRINT: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul'] };
const COUNTDOWN: GameConfig = { mode: 'countdown', perProblemSec: 12, focus: 'off', ops: ['mul'] };

function setup() {
  const db = openMigratedDb();
  const repos = createRepos(betterSqliteDriver(db), new FakeWallClock());
  return { db, repos };
}

async function newGame(repos: ReturnType<typeof setup>['repos'], profileId: number, config: GameConfig) {
  const g = await repos.games.start({
    profileId,
    cardId: null,
    config,
    configKey: `k-${config.mode}`,
    seed: 1,
    rulesVersion: 1,
    appVersion: '0.1.0',
    themeId: 'sunnySquares',
  });
  return g.id;
}

const rec = (seq: number, outcome: Outcome, responseMs: number): AttemptRecord =>
  attemptRecord(seq, {
    outcome,
    responseMs,
    givenAnswer: outcome === 'right' ? 56 : outcome === 'wrong' ? 1 : null,
    points: outcome === 'right' ? 3 : outcome === 'wrong' ? -1 : 0,
  });

async function profile(repos: ReturnType<typeof setup>['repos'], nickname: string) {
  const res = await repos.profiles.create({ nickname, colour: 'slate', glyph: 'circle' });
  if (!res.ok) throw new Error('fixture');
  return res.profile.id;
}

describe('Q2 timeHistogram', () => {
  it('puts Sprint times on 2 s bin edges and caps the last bin at "10 s+"', async () => {
    const { repos } = setup();
    const pid = await profile(repos, 'Maya');
    const gid = await newGame(repos, pid, SPRINT);
    const times: [Outcome, number][] = [
      ['right', 0],
      ['right', 1999],
      ['right', 2000],
      ['wrong', 9999],
      ['skipped', 10_000],
      ['right', 25_000],
    ];
    let seq = 0;
    for (const [o, ms] of times) await repos.attempts.insert(gid, pid, rec(++seq, o, ms));
    const spec = histogramSpec(SPRINT);
    const rows = await repos.queries.timeHistogram(gid, spec.binMs, spec.lastBin);
    const bins = buildHistogram(spec, rows);
    expect(bins.map((b) => [b.right, b.wrong, b.skipped])).toEqual([
      [2, 0, 0],
      [1, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 0, 1],
    ]);
  });

  it('Countdown: bins of ceil(L/6) s, and timed_out lands in the separate ran-out bin', async () => {
    const { repos } = setup();
    const pid = await profile(repos, 'Maya');
    const gid = await newGame(repos, pid, COUNTDOWN);
    await repos.attempts.insert(gid, pid, rec(1, 'right', 1500));
    await repos.attempts.insert(gid, pid, rec(2, 'right', 11_999));
    await repos.attempts.insert(gid, pid, rec(3, 'timed_out', 12_000));
    await repos.attempts.insert(gid, pid, rec(4, 'timed_out', 12_000));
    const spec = histogramSpec(COUNTDOWN);
    expect(spec.binMs).toBe(2000);
    const rows = await repos.queries.timeHistogram(gid, spec.binMs, spec.lastBin);
    expect(rows.find((r) => r.bin === -1)).toMatchObject({ outcome: 'timed_out', n: 2 });
    const bins = buildHistogram(spec, rows);
    expect(bins).toHaveLength(7);
    expect(bins[0].right).toBe(1);
    expect(bins[5].right).toBe(1);
    expect(bins[6]).toMatchObject({ bin: -1, skipped: 2 });
  });

  it('returns no rows for a game without attempts', async () => {
    const { repos } = setup();
    const pid = await profile(repos, 'Maya');
    const gid = await newGame(repos, pid, SPRINT);
    expect(await repos.queries.timeHistogram(gid, 2000, 5)).toEqual([]);
  });
});

describe('Q7 lifetimeTotals', () => {
  it('sums outcomes over completed games of one profile; ignores abandoned games and other profiles', async () => {
    const { repos } = setup();
    const a = await profile(repos, 'Maya');
    const b = await profile(repos, 'Robin');
    const g1 = await newGame(repos, a, SPRINT);
    const g2 = await newGame(repos, a, COUNTDOWN);
    const g3 = await newGame(repos, b, SPRINT);
    await repos.attempts.insert(g1, a, rec(1, 'right', 1000));
    await repos.attempts.insert(g1, a, rec(2, 'wrong', 1000));
    await repos.attempts.insert(g2, a, rec(1, 'right', 1000));
    await repos.attempts.insert(g2, a, rec(2, 'timed_out', 5000));
    await repos.attempts.insert(g3, b, rec(1, 'skipped', 1000));
    const done = { score: 0, gameMs: 1000, pausedMs: 0, npc: null, versusResult: null };
    await repos.games.complete(g1, { ...done, score: 2 });
    await repos.games.complete(g2, { ...done, score: 3 });
    await repos.games.complete(g3, done);
    const g4 = await newGame(repos, a, SPRINT);
    await repos.attempts.insert(g4, a, rec(1, 'right', 1000));
    await repos.games.abandon(g4, 'user');
    const totals = Object.fromEntries((await repos.queries.lifetimeTotals(a)).map((r) => [r.outcome, r.n]));
    expect(totals).toEqual({ right: 2, wrong: 1, timed_out: 1 });
  });
});
