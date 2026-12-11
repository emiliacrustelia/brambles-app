// Adaptive-practice queries against SQLite (PLAN §4.8, §4.9 "SQL tests"): Q9 gives the same n,
// n_right and median as Q8 for every cell once `factStats.ts` derives them, and Q10 returns the
// newest 200 right answers of an operation. Also: the snapshot the setup builds from them.
import * as fc from 'fast-check';

import { createRepos } from '@/db/repos';
import { statFromRows, q8Summary, buildBaselines } from '@/engine/adaptive/factStats';
import { makeFact } from '@/engine/facts';
import type { GameConfig, Op, Outcome } from '@/engine/game/types';
import { loadFactStats } from '@/state/sessionStore';
import { FakeWallClock } from '../fakes/clock';
import { attemptRecord } from '../contracts/repos.contract';
import { betterSqliteDriver } from './driver';
import { openMigratedDb } from './migrate';

const OUTCOMES: Outcome[] = ['right', 'right', 'right', 'wrong', 'skipped', 'timed_out'];
const POINTS = { right: 3, wrong: -1, skipped: 0, timed_out: 0 } as const;

async function setup(ops: readonly Op[]) {
  const db = openMigratedDb();
  const wallClock = new FakeWallClock();
  const repos = createRepos(betterSqliteDriver(db), wallClock);
  const res = await repos.profiles.create({ nickname: 'Maya', colour: 'slate', glyph: 'circle' });
  if (!res.ok) throw new Error('fixture');
  const profileId = res.profile.id;
  const config: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'gentle', ops };
  const newGame = () =>
    repos.games.start({ profileId, cardId: null, config, configKey: 'r1|sprint|d=180|f=gentle|ops=x', seed: 1, rulesVersion: 1, appVersion: '0.1.0', themeId: 'sunnySquares' });
  return { db, repos, profileId, newGame, wallClock };
}

interface Spec {
  readonly op: Op;
  readonly row: number;
  readonly col: number;
  readonly outcome: Outcome;
  readonly responseMs: number;
}

/** A random list of attempts on a small set of cells, so cells get 0 to 20+ attempts each. */
const arbSpecs = (op: Op) =>
  fc.array(
    fc.record({
      row: fc.integer({ min: op === 'div' ? 1 : 0, max: 3 }),
      col: fc.integer({ min: 0, max: 3 }),
      outcome: fc.constantFrom(...OUTCOMES),
      responseMs: fc.integer({ min: 200, max: 20_000 }),
    }),
    { minLength: 1, maxLength: 120 },
  );

async function insertAll(s: Awaited<ReturnType<typeof setup>>, specs: readonly Spec[]) {
  let game = await s.newGame();
  let seq = 0;
  for (const sp of specs) {
    if (seq === 40) {
      game = await s.newGame();
      seq = 0;
    }
    seq++;
    const f = makeFact(sp.op, sp.row, sp.col);
    const skipped = sp.outcome === 'skipped' || sp.outcome === 'timed_out';
    await s.repos.attempts.insert(
      game.id,
      s.profileId,
      attemptRecord(seq, {
        op: sp.op,
        factRow: sp.row,
        factCol: sp.col,
        leftOperand: f.left,
        rightOperand: f.right,
        correctAnswer: f.answer,
        givenAnswer: skipped ? null : sp.outcome === 'right' ? f.answer : f.answer + 1,
        outcome: sp.outcome,
        points: POINTS[sp.outcome],
        responseMs: sp.responseMs,
        firstKeyMs: skipped ? null : Math.floor(sp.responseMs / 2),
        keyPresses: skipped ? 0 : 3,
      }),
    );
    s.wallClock.advance(1000);
  }
}

describe('Q9 against Q8 (§4.8: one shared last10 window)', () => {
  it.each(['add', 'sub', 'mul', 'div'] as const)('%s: n, n_right and median equal Q8 for every cell (random fixtures)', async (op) => {
    await fc.assert(
      fc.asyncProperty(arbSpecs(op), async (raw) => {
        const s = await setup([op]);
        await insertAll(
          s,
          raw.map((r) => ({ ...r, op })),
        );
        const q8 = await s.repos.queries.familiarity(s.profileId, op);
        const q9 = await s.repos.queries.factRows(s.profileId, op);
        const base = buildBaselines({ startedAt: 0, byOp: { [op]: { facts: q9, pace: [] } } }, [op]);
        expect(q8.length).toBeGreaterThan(0);
        for (const cell of q8) {
          const rows = q9.filter((r) => r.fact_row === cell.fact_row && r.fact_col === cell.fact_col);
          expect(rows.length).toBeLessThanOrEqual(10);
          const answer = makeFact(op, cell.fact_row, cell.fact_col).answer;
          const st = statFromRows(rows, { op, answer, prior: 0.55 }, base);
          expect({ n: st.n, nRight: st.nRight, medianMs: st.medianMs }).toEqual({ n: cell.n, nRight: cell.n_right, medianMs: cell.median_ms });
          expect(q8Summary(rows)).toEqual({ n: cell.n, nRight: cell.n_right, medianMs: cell.median_ms });
        }
        // the same cells, nothing more
        const cells = new Set(q9.map((r) => `${r.fact_row}:${r.fact_col}`));
        expect(cells.size).toBe(q8.length);
        s.db.close();
      }),
      { numRuns: 15 },
    );
  });
});

describe('Q10 (§4.8 pace baseline)', () => {
  it('returns the newest 200 right answers of the operation only, newest first', async () => {
    const s = await setup(['mul', 'add']);
    const specs: Spec[] = [];
    for (let k = 0; k < 300; k++) specs.push({ op: 'mul', row: k % 13, col: (k * 5) % 13, outcome: k % 4 === 0 ? 'wrong' : 'right', responseMs: 1000 + k });
    for (let k = 0; k < 30; k++) specs.push({ op: 'add', row: 1, col: 2, outcome: 'right', responseMs: 900 });
    await insertAll(s, specs);
    const q10 = await s.repos.queries.paceRows(s.profileId, 'mul');
    expect(q10).toHaveLength(200);
    const allRight = s.db.prepare("SELECT id FROM attempt WHERE op = 'mul' AND outcome = 'right' ORDER BY id DESC").all() as { id: number }[];
    expect(q10.map((r) => r.id)).toEqual(allRight.slice(0, 200).map((r) => r.id));
    expect(q10.every((r) => r.response_ms >= 1000)).toBe(true); // no add rows
    expect(await s.repos.queries.paceRows(s.profileId, 'add')).toHaveLength(30);
    expect(await s.repos.queries.paceRows(s.profileId, 'div')).toEqual([]);
    s.db.close();
  });
});

describe('loadFactStats (§4.8 "Snapshot and replay")', () => {
  it('runs Q9 and Q10 for each chosen operation and nothing on Off', async () => {
    const s = await setup(['mul', 'div']);
    await insertAll(s, [
      { op: 'mul', row: 7, col: 8, outcome: 'right', responseMs: 2100 },
      { op: 'div', row: 8, col: 7, outcome: 'wrong', responseMs: 3000 },
      { op: 'add', row: 2, col: 2, outcome: 'right', responseMs: 800 },
    ]);
    const gentle = await loadFactStats(s.repos.queries, s.profileId, { mode: 'sprint', durationSec: 180, focus: 'gentle', ops: ['mul', 'div'] }, 42);
    expect(gentle.startedAt).toBe(42);
    expect(Object.keys(gentle.byOp).sort()).toEqual(['div', 'mul']);
    expect(gentle.byOp.mul?.facts).toHaveLength(1);
    expect(gentle.byOp.mul?.pace).toHaveLength(1);
    expect(gentle.byOp.div?.facts).toHaveLength(1);
    expect(gentle.byOp.div?.pace).toHaveLength(0);
    const off = await loadFactStats(s.repos.queries, s.profileId, { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul'] }, 42);
    expect(off).toEqual({ startedAt: 42, byOp: {} });
    s.db.close();
  });
});
