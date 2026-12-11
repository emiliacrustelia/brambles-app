// Per-fact statistics (PLAN §4.2, §4.9 "Time pipeline" and "Score and buckets").
import * as fc from 'fast-check';

import { attemptRow, paceOf, practised, snapshotOf, START } from '../../../test/engine/adaptiveFixtures';
import { familiarityBands, familiarityLevel } from '../bands';
import type { Outcome } from '../game/types';
import type { FactAttemptRow } from '../selector';
import {
  adjustedTime,
  bucketOf,
  buildBaselines,
  factStat,
  isValidTime,
  keystrokeCost,
  median,
  missComponent,
  pushAttempt,
  q8Summary,
  ringEntry,
  slowCutoff,
  statFromRows,
  timeComponent,
  type Baselines,
  type FactInfo,
  type RingEntry,
} from './factStats';

const MUL_7x8: FactInfo = { op: 'mul', answer: 56, prior: 0.55 };
const ADD_3p4: FactInfo = { op: 'add', answer: 7, prior: 0.75 };
const right = (t: number | null, rt = 2000): RingEntry => ({ miss: 0, rt, t });
const miss: RingEntry = { miss: 1, rt: 3000, t: null };
const BASE: Baselines = { keystrokeMs: 350, byOp: { mul: { paceMs: 2000, cutoffMs: null }, add: { paceMs: 2000, cutoffMs: null } } };

describe('step 1: valid times (§4.2)', () => {
  it('399 ms is too fast, 400 ms counts', () => {
    expect(isValidTime(399, false)).toBe(false);
    expect(isValidTime(400, false)).toBe(true);
    expect(ringEntry('right', 399, 100, false, 7, 350, null).t).toBeNull();
    expect(ringEntry('right', 400, 100, false, 7, 350, null).t).toBe(100);
  });

  it('the first problem after a 3-2-1 is dropped from the times, but still counts as right', () => {
    const e = ringEntry('right', 2000, 1500, true, 7, 350, null);
    expect(e).toEqual({ miss: 0, rt: 2000, t: null });
    // ... and from the pace baseline
    const rows = practised('add', 1, { afterCountdown: true });
    const base = buildBaselines(snapshotOf({ add: rows }), ['add']);
    expect(base.byOp.add?.paceMs).toBe(3000); // nothing valid: the 3 s default
  });

  it('misses never carry a time', () => {
    for (const o of ['wrong', 'skipped', 'timed_out'] as Outcome[]) expect(ringEntry(o, 2000, 1500, false, 7, 350, null)).toEqual({ miss: 1, rt: 2000, t: null });
  });
});

describe('step 2: typing correction', () => {
  it('equal thinking time gives equal t_adj and T for answers 7 and 144 once typing is removed', () => {
    const c = 350;
    // 7: first key at 1500, then ✓; 144: first key at 1500, then 4, 4 and ✓.
    expect(adjustedTime(1500 + c, 1500, 7, c)).toBe(1500);
    expect(adjustedTime(1500 + 3 * c, 1500, 144, c)).toBe(1500);
    const seven = [ringEntry('right', 1850, 1500, false, 7, c, null), ringEntry('right', 1850, 1500, false, 7, c, null)];
    const big = [ringEntry('right', 2550, 1500, false, 144, c, null), ringEntry('right', 2550, 1500, false, 144, c, null)];
    expect(timeComponent(seven, 1000)).toBeCloseTo(timeComponent(big, 1000), 12);
    expect(timeComponent(seven, 1000)).toBeGreaterThan(0);
  });

  it('removes at most the time after the first key; backspaces (slower typing) stay in', () => {
    expect(adjustedTime(2000, 1900, 56, 350)).toBe(1900); // only 100 ms after the first key
    expect(adjustedTime(4000, 1500, 56, 350)).toBe(4000 - 700); // hesitation after the first key stays
    expect(adjustedTime(2000, null, 56, 350)).toBe(2000);
  });

  it('keystroke cost: the median per keystroke over the newest 200, clamped; 350 ms before 20', () => {
    const rows = (n: number, keyMs: number) => practised('mul', 1, { keyMs }).slice(0, n).map(paceOf);
    expect(keystrokeCost(rows(19, 500))).toBe(350);
    expect(keystrokeCost(rows(20, 500))).toBe(500);
    expect(keystrokeCost(rows(40, 50))).toBe(150);
    expect(keystrokeCost(rows(40, 2000))).toBe(1000);
    // answers with one key press (no ✓ after a digit cannot happen; guard anyway) are ignored
    expect(keystrokeCost(rows(30, 500).map((r) => ({ ...r, key_presses: 1 })))).toBe(350);
  });
});

describe('step 3: slow outliers', () => {
  it('needs 20 times; MAD is floored at 0.1 in log space', () => {
    expect(slowCutoff(Array(19).fill(1000))).toBeNull();
    expect(slowCutoff(Array(20).fill(1000))).toBeCloseTo(1000 * Math.exp(3 * 1.4826 * 0.1), 6);
  });

  it('cuts at median + 3 × 1.4826 × MAD of ln t', () => {
    // logs symmetric around ln 1000 with |dev| = 0.5 for all: MAD = 0.5
    const times = [...Array(10).fill(1000 * Math.exp(0.5)), ...Array(10).fill(1000 * Math.exp(-0.5)), 1000];
    const cut = slowCutoff(times) as number;
    expect(cut).toBeCloseTo(1000 * Math.exp(3 * 1.4826 * 0.5), 6);
    // the same cut-off applies to the fact's own times
    expect(ringEntry('right', cut + 351, 0, false, 7, 350, cut).t).toBeNull();
    expect(ringEntry('right', cut + 350, 0, false, 7, 350, cut).t).toBeCloseTo(cut, 6);
  });
});

describe('step 4: pace', () => {
  it('per operation with 20 or more valid answers, else all chosen operations, else 3 s', () => {
    const add = practised('add', 1, { thinkMs: 1200 }).slice(0, 25);
    const mul = practised('mul', 1, { thinkMs: 2400 }).slice(0, 10);
    const b = buildBaselines(snapshotOf({ add, mul }), ['add', 'mul']);
    expect(b.byOp.add?.paceMs).toBe(1200);
    // mul has 10: pooled median of 25 × 1200 and 10 × 2400
    expect(b.byOp.mul?.paceMs).toBe(1200);
    const few = buildBaselines(snapshotOf({ mul }), ['mul']);
    expect(few.byOp.mul).toEqual({ paceMs: 3000, cutoffMs: null });
    expect(few.keystrokeMs).toBe(350);
    expect(buildBaselines({ startedAt: START, byOp: {} }, ['div']).byOp.div).toEqual({ paceMs: 3000, cutoffMs: null });
  });
});

describe('step 5 and the blend', () => {
  it('T is 0 at or under pace, 1 at three times slower, 0 with fewer than 2 times', () => {
    expect(timeComponent([right(1000), right(1000)], 2000)).toBe(0);
    expect(timeComponent([right(6000), right(6000)], 2000)).toBeCloseTo(1, 12);
    expect(timeComponent([right(18000), right(18000)], 2000)).toBe(1);
    expect(timeComponent([right(6000)], 2000)).toBe(0);
    expect(timeComponent([right(6000), miss, right(null)], 2000)).toBe(0);
  });

  it('a child twice as slow everywhere gets the same T for every fact', () => {
    const make = (scale: number) => {
      const rows: FactAttemptRow[] = [];
      for (let row = 0; row <= 12; row++) {
        for (let col = 0; col <= 12; col++) {
          const think = (900 + ((row * 7 + col * 3) % 11) * 150) * scale;
          for (let k = 0; k < 3; k++) rows.push(attemptRow('mul', row, col, { thinkMs: think + k * 40 * scale, keyMs: 300 * scale }));
        }
      }
      return rows;
    };
    const fast = snapshotOf({ mul: make(1) });
    const slow = snapshotOf({ mul: make(2) });
    const bf = buildBaselines(fast, ['mul']);
    const bs = buildBaselines(slow, ['mul']);
    expect(bs.keystrokeMs).toBeCloseTo(2 * bf.keystrokeMs, 9);
    expect((bs.byOp.mul?.paceMs as number) / (bf.byOp.mul?.paceMs as number)).toBeCloseTo(2, 9);
    const rowsOf = (snap: typeof fast, row: number, col: number) => (snap.byOp.mul?.facts ?? []).filter((r) => r.fact_row === row && r.fact_col === col);
    let someT = false;
    for (const [row, col] of [[7, 8], [3, 4], [12, 12], [0, 5], [9, 6]]) {
      const info: FactInfo = { op: 'mul', answer: row * col, prior: 0.55 };
      const tf = statFromRows(rowsOf(fast, row, col), info, bf).T;
      const ts = statFromRows(rowsOf(slow, row, col), info, bs).T;
      expect(ts).toBeCloseTo(tf, 9);
      if (tf > 0) someT = true;
    }
    expect(someT).toBe(true);
  });

  it('λ weights and the α₀ prior at n = 1', () => {
    expect(missComponent([], 0.9)).toBeCloseTo(0.1, 12);
    expect(missComponent([miss], 0.9)).toBeCloseTo((1 + 0.1) / 2, 12);
    expect(missComponent([right(1)], 0.9)).toBeCloseTo(0.1 / 2, 12);
    expect(missComponent([miss, right(1), right(1)], 0.55)).toBeCloseTo((1 + 0.45) / (1 + 0.8 + 0.64 + 1), 12);
    // an attempt three back counts about half as much as the latest
    expect(missComponent([right(1), right(1), right(1), miss], 1)).toBeCloseTo(0.512 / (1 + 0.8 + 0.64 + 0.512 + 1), 12);
    const s = factStat([miss], ADD_3p4, 2000, null);
    expect(s.E).toBeCloseTo((1 + 0.25) / 2, 12);
    expect(s.p).toBeCloseTo(1 - s.E, 12);
    expect(s.S).toBeCloseTo(0.6 * s.E, 12);
  });
});

describe('buckets (§4.2)', () => {
  it('n = 0 is new; n = 1-2 learning whatever the outcome', () => {
    expect(factStat([], MUL_7x8, 2000, null).bucket).toBe('new');
    expect(factStat([miss], MUL_7x8, 2000, 1).bucket).toBe('learning');
    expect(factStat([right(500), right(500)], MUL_7x8, 2000, 1).bucket).toBe('learning');
    expect(factStat([miss, miss], MUL_7x8, 2000, 1).bucket).toBe('learning');
  });

  it('unreliable (more than 20% missed) is always struggling (fast-check)', () => {
    fc.assert(
      fc.property(fc.array(fc.boolean(), { minLength: 3, maxLength: 10 }), fc.integer({ min: 400, max: 20000 }), (misses, t) => {
        const ring = misses.map((m) => (m ? miss : right(t)));
        const s = factStat(ring, MUL_7x8, 2000, 1);
        const rate = misses.filter(Boolean).length / misses.length;
        if (rate > 0.2) expect(s.bucket).toBe('struggling');
        if (rate > 0.2) expect(s.level).toBeNull();
      }),
    );
    expect(bucketOf(5, 4, 0)).toBe('known'); // 1 miss in 5 = 20%: still shaded
    expect(bucketOf(3, 2, 0)).toBe('struggling'); // 1 miss in 3
  });

  it('known facts split by S: < 0.25 known, < 0.5 learning, else struggling', () => {
    expect(bucketOf(10, 10, 0.2499)).toBe('known');
    expect(bucketOf(10, 10, 0.25)).toBe('learning');
    expect(bucketOf(10, 10, 0.4999)).toBe('learning');
    expect(bucketOf(10, 10, 0.5)).toBe('struggling');
  });

  it('the level comes from the raw median and the shared digit-scaled bands (§7.4, client decision Q6)', () => {
    const ring = [right(2000, 2500), right(2000, 2500), right(2000, 2500)];
    expect(factStat(ring, MUL_7x8, 2000, 1).level).toBe(5); // 56: two digits, level 5 below 3 s
    expect(factStat(ring, ADD_3p4, 2000, 1).level).toBe(4); // 7: one digit, level 4 from 2 s
    expect(factStat(ring, ADD_3p4, 2000, 1).level).toBe(familiarityLevel(2500, familiarityBands(7)));
  });
});

describe('Q8 parity and the ring', () => {
  const arbRows = fc.array(
    fc.record({
      outcome: fc.constantFrom<Outcome>('right', 'right', 'right', 'wrong', 'skipped', 'timed_out'),
      response_ms: fc.integer({ min: 0, max: 60000 }),
    }),
    { maxLength: 25 },
  );

  it('n, n_right and the median equal Q8 on random fixtures', () => {
    fc.assert(
      fc.property(arbRows, (spec) => {
        const rows = spec.map((r, k) => ({ ...attemptRow('mul', 7, 8, { outcome: r.outcome }), id: 1000 + k, response_ms: r.response_ms }));
        const shuffled = rows.slice().reverse();
        const q8 = q8Summary(shuffled);
        const newest = rows.slice(-10);
        const rights = newest.filter((r) => r.outcome === 'right').map((r) => r.response_ms).sort((a, b) => a - b);
        const m = rights.length;
        const ref = m === 0 ? null : m % 2 ? rights[(m - 1) / 2] : (rights[m / 2 - 1] + rights[m / 2]) / 2;
        expect(q8).toEqual({ n: newest.length, nRight: rights.length, medianMs: ref });
        const st = statFromRows(shuffled, MUL_7x8, BASE);
        expect({ n: st.n, nRight: st.nRight, medianMs: st.medianMs }).toEqual(q8);
      }),
    );
  });

  it('the last-seen time is the newest created_at', () => {
    const rows = [attemptRow('mul', 7, 8, { daysAgo: 5 }), attemptRow('mul', 7, 8, { daysAgo: 2 }), attemptRow('mul', 7, 8, { daysAgo: 9 })];
    expect(statFromRows(rows, MUL_7x8, BASE).lastSeenAt).toBe(rows[1].created_at);
    expect(statFromRows([], MUL_7x8, BASE).lastSeenAt).toBeNull();
  });

  it('pushAttempt keeps the newest 10 and stamps the game start as last seen', () => {
    let s = statFromRows([], MUL_7x8, BASE);
    for (let k = 0; k < 12; k++) {
      s = pushAttempt(s, { outcome: k === 0 ? 'wrong' : 'right', responseMs: 2500, firstKeyMs: 1800, keyPresses: 3, afterCountdown: false }, MUL_7x8, BASE, START);
    }
    expect(s.n).toBe(10);
    expect(s.nRight).toBe(10); // the early miss has left the window
    expect(s.lastSeenAt).toBe(START);
    expect(s.ring[0].t).toBe(2500 - 700);
  });

  it('median of an empty list is null', () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
});
