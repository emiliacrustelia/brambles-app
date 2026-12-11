// The adaptive selector (PLAN §4.3, §4.4, §4.7, §4.8; §4.9 "Selector" unit tests).
import * as fc from 'fast-check';

import { attemptRow, practised, snapshotOf, START } from '../../../test/engine/adaptiveFixtures';
import { Driver } from '../../../test/engine/driver';
import { ALL_SUBSETS } from '../../../test/engine/subsets';
import { bagSelector } from '../bag';
import { factFromId } from '../facts';
import { createGame, step } from '../game/step';
import type { EngineEvent, FactId, GameConfig, Mode, Op, Outcome, PickReason } from '../game/types';
import type { RngState } from '../ports';
import { seedStream } from '../rng';
import type { AttemptTiming, FactAttemptRow, FactStatsSnapshot } from '../selector';
import { familyKey } from './tiers';
import { adaptiveSelector as sel, poolInfo, type AdaptiveState } from './selector';

const cfg = (ops: readonly Op[], focus: 'gentle' | 'strong' | 'off' = 'gentle', mode: Mode = 'sprint'): GameConfig =>
  mode === 'sprint'
    ? { mode, durationSec: 180, focus, ops }
    : mode === 'countdown'
      ? { mode, perProblemSec: 5, focus, ops }
      : { mode, npc: { preset: 'medium' }, focus, ops };

const timing = (outcome: Outcome, afterCountdown = false): AttemptTiming =>
  outcome === 'right'
    ? { outcome, responseMs: 1800, firstKeyMs: 1200, keyPresses: 3, afterCountdown }
    : { outcome, responseMs: 2500, firstKeyMs: outcome === 'wrong' ? 1500 : null, keyPresses: outcome === 'wrong' ? 3 : 0, afterCountdown };

interface Played {
  readonly fact: FactId;
  readonly reason: PickReason;
  /** p̂ < 0.7 when picked. */
  readonly hard: boolean;
}

interface Run {
  s: AdaptiveState;
  r: RngState;
  seq: number;
  picks: Played[];
}

function start(config: GameConfig, stats: FactStatsSnapshot, seed = 1): Run {
  const init = sel.init({ config, stats, rng: seedStream(seed, 'child') });
  return { s: init.state, r: init.rng, seq: 0, picks: [] };
}

/** Picks then records `n` problems; `outcome` decides each answer. */
function play(run: Run, n: number, outcome: (p: Played, k: number) => Outcome = () => 'right', afterCountdownAt?: number): Run {
  for (let k = 0; k < n; k++) {
    const seq = run.seq + 1;
    const ac = seq === 1 || seq === afterCountdownAt;
    const before = run.s;
    const p = sel.pick(run.s, { seq, afterCountdown: ac }, run.r);
    const i = poolInfo(before.ops).index.get(p.pick.fact) as number;
    const played: Played = { fact: p.pick.fact, reason: p.pick.reason, hard: before.stats[i].p < 0.7 };
    run.r = p.rng;
    run.s = sel.record(p.state, p.pick.fact, timing(outcome(played, run.picks.length), ac));
    run.seq = seq;
    run.picks.push(played);
  }
  return run;
}

/** A practised child: every × fact answered right 5 times, a few days ago. */
const KNOWN_MUL = snapshotOf({ mul: practised('mul', 5, { daysAgo: 3 }) });

/** Half the × facts are hard (often missed), the rest known. */
function mixedMul(): FactStatsSnapshot {
  const rows: FactAttemptRow[] = [];
  for (let row = 0; row <= 12; row++) {
    for (let col = 0; col <= 12; col++) {
      const hard = (row + col) % 2 === 0;
      for (let k = 0; k < 5; k++) rows.push(attemptRow('mul', row, col, { outcome: hard && k % 2 === 0 ? 'wrong' : 'right', daysAgo: 2 }));
    }
  }
  return snapshotOf({ mul: rows });
}

describe('init', () => {
  it('builds the adaptive state for Gentle and Strong; Off is the bag', () => {
    const r = sel.init({ config: cfg(['mul']), stats: KNOWN_MUL, rng: seedStream(1, 'child') });
    expect(r.rng).toEqual(seedStream(1, 'child')); // init draws nothing
    expect(r.state.stats).toHaveLength(169);
    expect(r.state.stats.every((s) => s.bucket === 'known')).toBe(true);
    expect(r.state.focus).toBe('gentle');
    expect(() => sel.init({ config: cfg(['mul'], 'off'), stats: KNOWN_MUL, rng: seedStream(1, 'child') })).toThrow();
  });

  it('ignores rows of ÷ row 0 and unknown cells', () => {
    const stats: FactStatsSnapshot = {
      startedAt: START,
      byOp: { div: { facts: [{ ...attemptRow('div', 3, 4), fact_row: 0 }, { ...attemptRow('div', 3, 4), fact_col: 13 }], pace: [] } },
    };
    const s = start(cfg(['div']), stats).s;
    expect(s.stats.every((x) => x.n === 0)).toBe(true);
  });

  it('record of a fact outside the pool is a programming error', () => {
    const s = start(cfg(['mul']), KNOWN_MUL).s;
    expect(() => sel.record(s, 'add:1:1', timing('right'))).toThrow();
  });
});

describe('warm-up (§4.4)', () => {
  it('3 warm-up picks at the start, from the easiest known facts', () => {
    const run = play(start(cfg(['mul']), KNOWN_MUL), 6);
    expect(run.picks.map((p) => p.reason).slice(0, 3)).toEqual(['warmup', 'warmup', 'warmup']);
    expect(run.picks.slice(3).every((p) => p.reason !== 'warmup')).toBe(true);
  });

  it('a new profile gets tier-1 facts', () => {
    const run = play(start(cfg(['add', 'mul']), { startedAt: START, byOp: {} }), 3);
    for (const p of run.picks) {
      const f = factFromId(p.fact);
      expect([f.row, f.col].some((x) => x === 0 || x === 1)).toBe(true);
    }
  });

  it('1 warm-up after a resume', () => {
    const run = play(start(cfg(['mul']), KNOWN_MUL), 12, () => 'right', 9);
    expect(run.picks.map((p) => p.reason === 'warmup')).toEqual([true, true, true, false, false, false, false, false, true, false, false, false]);
  });

  it('through the engine: a pause voids the warm-up pick and the 3-2-1 brings a warm-up back', () => {
    const d = new Driver(cfg(['add', 'mul']), { seed: 4 });
    d.start().untilAnswering();
    expect(d.state.problem?.pick).toBe('warmup');
    d.pause().resume().untilAnswering();
    expect(d.state.problem?.seq).toBe(1);
    d.answer(true).untilAnswering().answer(true).untilAnswering().answer(true).untilAnswering();
    expect(d.attempts.map((a) => a.pick)).toEqual(['warmup', 'warmup', 'warmup']);
    expect(d.state.problem?.pick).not.toBe('warmup');
    d.answer(true).untilAnswering().pause().resume().untilAnswering();
    expect(d.state.problem?.pick).toBe('warmup');
    expect(d.state.problem?.afterCountdown).toBe(true);
  });
});

describe('void (§4.3 "Pause")', () => {
  it('a voided fact counts as not shown and a forced slot it held stays due', () => {
    let run = play(start(cfg(['mul'], 'gentle', 'countdown'), KNOWN_MUL), 4, (_, k) => (k === 3 ? 'wrong' : 'right'));
    run = play(run, 5);
    const before = run.s;
    const p = sel.pick(before, { seq: 10, afterCountdown: false }, run.r);
    expect(p.pick.reason).toBe('retry');
    const v = sel.void(p.state, p.pick.fact, p.rng);
    expect(v.rng).toEqual(p.rng);
    expect(v.state.queue).toEqual(before.queue);
    expect(v.state.recent).toEqual(before.recent);
    expect(v.state.shown).toEqual(before.shown);
    expect(v.state.undo).toBeNull();
    // the retry is picked again after the 3-2-1 once the warm-up is done
    const w = sel.pick(v.state, { seq: 10, afterCountdown: true }, v.rng);
    expect(w.pick.reason).toBe('warmup');
    // voiding something that was not the last pick changes nothing
    expect(sel.void(v.state, 'mul:3:3', v.rng).state).toBe(v.state);
  });
});

describe('retries (§4.4)', () => {
  it('a missed fact returns exactly 6 problems later', () => {
    const run = play(start(cfg(['mul'], 'gentle', 'countdown'), KNOWN_MUL), 12, (_, k) => (k === 3 ? 'wrong' : 'right'));
    expect(run.picks[9]).toMatchObject({ fact: run.picks[3].fact, reason: 'retry' });
    expect(run.picks.filter((p) => p.reason === 'retry')).toHaveLength(1);
  });

  it('at most 2 retries per fact per game', () => {
    let missed: FactId | null = null;
    const run = play(start(cfg(['mul'], 'gentle', 'countdown'), KNOWN_MUL), 30, (p, k) => {
      if (k === 3) missed = p.fact;
      return p.fact === missed ? 'wrong' : 'right';
    });
    const retries = run.picks.filter((p) => p.reason === 'retry');
    expect(retries.map((p) => p.fact)).toEqual([missed, missed]);
    expect(run.picks[9].reason).toBe('retry');
    expect(run.picks[15].reason).toBe('retry');
  });

  it('a new fact missed on its first showing: retry and rehearsal merge, the second rehearsal stays', () => {
    let run = start(cfg(['add']), { startedAt: START, byOp: {} });
    run = play(run, 1, () => 'wrong');
    const fact = run.picks[0].fact;
    const i = poolInfo(['add']).index.get(fact) as number;
    expect(run.s.queue).toEqual([
      { i, due: 7, kind: 'retry' },
      { i, due: 14, kind: 'rehearsal' },
    ]);
  });
});

describe('new-fact rehearsal (§4.4, §4.7)', () => {
  it('a new fact returns 6 and 13 problems after its first showing', () => {
    const run = play(start(cfg(['add']), { startedAt: START, byOp: {} }), 20);
    const first = run.picks[0].fact;
    expect(run.picks[6]).toMatchObject({ fact: first, reason: 'rehearsal' });
    expect(run.picks[13]).toMatchObject({ fact: first, reason: 'rehearsal' });
  });
});

describe('confidence run (§4.4)', () => {
  it('3 easiest picks after 2 misses in a row, before any due retry', () => {
    const run = play(start(cfg(['mul'], 'gentle', 'countdown'), KNOWN_MUL), 14, (_, k) => (k === 3 || k === 4 ? 'wrong' : 'right'));
    expect(run.picks.slice(5, 8).map((p) => p.reason)).toEqual(['confidence', 'confidence', 'confidence']);
    expect(run.picks[8].reason).not.toBe('confidence');
    expect(run.picks[9]).toMatchObject({ fact: run.picks[3].fact, reason: 'retry' });
    expect(run.picks[10]).toMatchObject({ fact: run.picks[4].fact, reason: 'retry' });
  });
});

describe('constraints (§4.3)', () => {
  it('no repeat within 5 problems and twins/inverses 2 apart, over random seeds', () => {
    const snap = snapshotOf({ mul: practised('mul', 4), div: practised('div', 4), add: practised('add', 2).slice(0, 200) });
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 31 }), fc.constantFrom<'gentle' | 'strong'>('gentle', 'strong'), (seed, focus) => {
        const rnd = seedStream(seed, 'outcomes');
        let st = rnd;
        const run = play(start(cfg(['add', 'mul', 'div'], focus), snap, seed), 60, () => {
          st = { ...st, a: (st.a * 1103515245 + 12345) >>> 0 };
          return st.a % 5 === 0 ? 'wrong' : 'right';
        });
        run.picks.forEach((p, k) => {
          for (let j = Math.max(0, k - 5); j < k; j++) expect(run.picks[j].fact).not.toBe(p.fact);
          const fam = familyKey(factFromId(p.fact));
          for (let j = Math.max(0, k - 2); j < k; j++) expect(familyKey(factFromId(run.picks[j].fact))).not.toBe(fam);
        });
      }),
      { numRuns: 25 },
    );
  });

  it.each([
    ['gentle', 2],
    ['strong', 3],
  ] as const)('hard cap on %s: at most %i hard in any 5; never two in a row in Sprint and Versus', (focus, cap) => {
    for (const mode of ['sprint', 'versus', 'countdown'] as const) {
      for (let seed = 1; seed <= 6; seed++) {
        const run = play(start(cfg(['mul'], focus, mode), mixedMul(), seed), 60, (p) => (p.hard ? 'wrong' : 'right'));
        const hard = run.picks.map((p) => p.hard);
        expect(hard.some(Boolean)).toBe(true);
        for (let k = 0; k + 5 <= hard.length; k++) expect(hard.slice(k, k + 5).filter(Boolean).length).toBeLessThanOrEqual(cap);
        if (mode !== 'countdown') for (let k = 1; k < hard.length; k++) expect(hard[k] && hard[k - 1]).toBe(false);
      }
    }
  });

  it('when every fact is hard the hard cap relaxes first, but a fact never repeats at once', () => {
    const rows = practised('div', 3, { outcome: 'wrong' });
    const run = play(start(cfg(['div']), snapshotOf({ div: rows })), 40, () => 'wrong');
    expect(run.picks.every((p) => p.hard)).toBe(true);
    run.picks.forEach((p, k) => {
      if (k > 0) expect(run.picks[k - 1].fact).not.toBe(p.fact);
    });
  });

  it('÷ 0 and operations not chosen are never drawn (fast-check over subsets and seeds)', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ALL_SUBSETS), fc.integer({ min: 0, max: 2 ** 31 }), (ops, seed) => {
        const run = play(start(cfg(ops), { startedAt: START, byOp: {} }, seed), 40, (_, k) => (k % 4 === 0 ? 'wrong' : 'right'));
        for (const p of run.picks) {
          const f = factFromId(p.fact);
          expect(ops).toContain(f.op);
          if (f.op === 'div') expect(f.row).not.toBe(0);
        }
      }),
      { numRuns: 30 },
    );
  });
});

describe('controller and coverage (§4.3, §4.7)', () => {
  it('misses below the band lower m and pause new facts; a run of rights raises m', () => {
    let run = play(start(cfg(['mul']), KNOWN_MUL), 4);
    const m = run.s.m;
    run = play(run, 1, () => 'wrong');
    // padded success: 4 right + 1 miss + 5 × 0.85 = 0.825, inside the band: drift
    expect(run.s.newPaused).toBe(false);
    run = play(run, 1, () => 'wrong');
    expect(run.s.newPaused).toBe(true);
    expect(run.s.m).toBeLessThan(m);
    const low = run.s.m;
    run = play(run, 10);
    expect(run.s.m).toBeGreaterThan(low);
    expect(run.s.newPaused).toBe(false);
  });

  it('coverage floor: from problem 15 a game with fewer than 2 new facts introduces them in its free slots', () => {
    const snap = snapshotOf({ mul: practised('mul', 5).filter((r) => r.fact_row !== 12) });
    const run = play(start(cfg(['mul']), snap), 14);
    const paused: AdaptiveState = { ...run.s, newPaused: true, newShown: 0, queue: [], confidenceLeft: 0 };
    const a = sel.pick(paused, { seq: 15, afterCountdown: false }, run.r);
    expect(a.pick.reason).toBe('new');
    expect(factFromId(a.pick.fact).row).toBe(12);
    const b = sel.pick(sel.record(a.state, a.pick.fact, timing('right')), { seq: 16, afterCountdown: false }, a.rng);
    expect(b.pick.reason).toBe('new');
    // with 2 introduced, paused new facts stay paused
    const c = sel.pick({ ...paused, newShown: 2 }, { seq: 15, afterCountdown: false }, run.r);
    expect(c.pick.reason).not.toBe('new');
    // before problem 15 nothing is forced
    const d = sel.pick(paused, { seq: 14, afterCountdown: false }, run.r);
    expect(d.pick.reason).not.toBe('new');
  });

  it('new facts follow the frontier: the lowest unseen tier per operation', () => {
    const run = play(start(cfg(['add', 'mul']), { startedAt: START, byOp: {} }), 40);
    for (const p of run.picks.filter((x) => x.reason === 'new')) {
      const f = factFromId(p.fact);
      expect([f.row, f.col].some((x) => x === 0 || x === 1)).toBe(true); // tier 1 is far from used up
    }
    expect(run.picks.some((p) => p.reason === 'new')).toBe(true);
  });

  it('with every fact new and new facts paused, the easiest fact is still picked', () => {
    const s = start(cfg(['add']), { startedAt: START, byOp: {} }).s;
    const p = sel.pick({ ...s, warmupLeft: 0, newPaused: true }, { seq: 4, afterCountdown: false }, seedStream(3, 'child'));
    expect(p.pick.reason).toBe('new');
  });

  it('known facts are weighted by how overdue they are against their review interval', () => {
    const old = practised('mul', 5, { daysAgo: 1 }).map((r) => (r.fact_row === 7 ? { ...r, created_at: START - 40 * 86_400_000 } : r));
    const run = play(start(cfg(['mul']), snapshotOf({ mul: old })), 40);
    const sevens = run.picks.slice(3).filter((p) => factFromId(p.fact).row === 7).length;
    expect(sevens).toBeGreaterThan(40 / 13); // overdue facts are drawn more than their uniform share
  });
});

describe('Off and determinism (§4.9)', () => {
  it('Off reproduces the §3.2 bag sequence exactly through the engine', () => {
    const config = cfg(['add', 'sub'], 'off');
    const d = new Driver(config, { seed: 99 });
    expect(d.state.selector.kind).toBe('bag');
    d.start().untilAnswering();
    for (let k = 0; k < 30; k++) d.answer(k % 3 !== 0).untilAnswering();
    let s = bagSelector.init({ config, stats: { startedAt: 0, byOp: {} }, rng: seedStream(99, 'child') });
    const expected: FactId[] = [];
    let state = s.state;
    let r = s.rng;
    for (let k = 0; k < 31; k++) {
      const p = bagSelector.pick(state, { seq: k + 1, afterCountdown: k === 0 }, r);
      expected.push(p.pick.fact);
      state = p.state;
      r = p.rng;
    }
    s = { state, rng: r };
    expect(d.attempts.map((a) => `${a.op}:${a.factRow}:${a.factCol}`)).toEqual(expected.slice(0, 30));
    expect(d.attempts.every((a) => a.pick === 'bag')).toBe(true);
  });

  it('the same seed, snapshot and events give the same picks and the same state, byte for byte', () => {
    const config = cfg(['add', 'mul', 'div'], 'strong', 'countdown');
    const snap = mixedMul();
    const events: EngineEvent[] = [{ type: 'START', now: 0 }];
    let t = 3000;
    for (let k = 0; k < 20; k++) {
      events.push({ type: 'DIGIT', digit: (k % 9) as 1, now: t + 800 }, { type: 'SUBMIT', now: t + 1200 });
      if (k === 7) events.push({ type: 'PAUSE', now: t + 1300, wallNow: 50_000 }, { type: 'RESUME', now: t + 5000, wallNow: 54_000 });
      t += k === 7 ? 11_000 : 3000;
    }
    const replay = () => {
      let s = createGame(config, { gameId: 3, seed: 2024 }, snap, 0, { wrongAnswerHoldMs: 1200 });
      const picks: string[] = [];
      for (const ev of events) {
        const r = step(s, ev);
        s = r.state;
        for (const e of r.effects) if (e.type === 'persistAttempt') picks.push(`${e.attempt.op}:${e.attempt.factRow}:${e.attempt.factCol}:${e.attempt.pick}`);
      }
      return { picks, json: JSON.stringify(s) };
    };
    const a = replay();
    const b = replay();
    expect(a.picks.length).toBeGreaterThan(10);
    expect(b.picks).toEqual(a.picks);
    expect(b.json).toBe(a.json);
  });

  it('selector-level determinism over random seeds (fast-check)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 31 }), (seed) => {
        const a = play(start(cfg(['mul', 'div']), mixedMul(), seed), 30, (p) => (p.hard ? 'wrong' : 'right'));
        const b = play(start(cfg(['mul', 'div']), mixedMul(), seed), 30, (p) => (p.hard ? 'wrong' : 'right'));
        expect(b.picks).toEqual(a.picks);
        expect(JSON.stringify(b.s)).toBe(JSON.stringify(a.s));
      }),
      { numRuns: 10 },
    );
  });
});
