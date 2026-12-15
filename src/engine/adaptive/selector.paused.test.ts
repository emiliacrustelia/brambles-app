// Paused introduction and the real-introduction coverage floor (PLAN §4.3 "Default parameters",
// §4.4 "Live band", §4.7 "Coverage floor"; developer decision 2026-12-13, RULES_VERSION 2).
//
// Before: a struggling new child on all four operations saw the 6 warm-up and confidence facts
// in a fixed rotation all game (new facts paused, the hard cap silently relaxed every pick), the
// coverage floor never fired (warm-up facts counted as introductions), and − and ÷ never appeared.
import * as fc from 'fast-check';

import { ALL_OPS, EMPTY_SNAPSHOT, flatTable, flatTableMarkdown, playFlat, type FlatPick } from '../../../test/engine/flatLearner';
import { ALL_SUBSETS } from '../../../test/engine/subsets';
import { factFromId } from '../facts';
import type { GameConfig, Op, Outcome } from '../game/types';
import { seedStream } from '../rng';
import type { AttemptTiming } from '../selector';
import { ADAPTIVE_PARAMS as P } from './params';
import { adaptiveSelector as sel, poolInfo } from './selector';

const CAP = { gentle: P.levels.gentle.hardCap, strong: P.levels.strong.hardCap } as const;
const W = P.pausedIntroWindow;

/**
 * Every pick that breaks the hard cap or momentum had a paused introduction in the 4 before it.
 * `exemptEasiest` skips warm-up and confidence picks: `easiest` keeps its own relax ladder
 * (unchanged, §4.3), which with ÷ only (no tier-1 facts) may take a learning fact at relax 1.
 */
function expectCapBrokenOnlyWhenRateLimited(picks: readonly FlatPick[], cap: number, momentum: boolean, exemptEasiest = false): void {
  picks.forEach((p, k) => {
    if (!p.hard) return;
    if (exemptEasiest && (p.reason === 'warmup' || p.reason === 'confidence')) return;
    const before = picks.slice(Math.max(0, k - (W - 1)), k);
    const over = before.filter((x) => x.hard).length + 1 > cap;
    const twoInARow = momentum && k > 0 && picks[k - 1].hard;
    if (over || twoInARow) expect(before.some((x) => x.intro)).toBe(true);
  });
}

function expectIntroRate(picks: readonly FlatPick[]): void {
  for (let k = 0; k + W <= picks.length; k++) expect(picks.slice(k, k + W).filter((x) => x.intro).length).toBeLessThanOrEqual(1);
}

/** Paused introductions happen only while new facts are paused, and only with unseen facts. */
function expectIntrosWellFormed(picks: readonly FlatPick[]): void {
  for (const p of picks.filter((x) => x.intro)) {
    expect(p.reason).toBe('new');
    expect(p.seen).toBe(false);
    expect(p.state.newPaused).toBe(true);
  }
}

describe('paused introduction (§4.4, developer decision 2026-12-13)', () => {
  describe.each([
    ['gentle', 'skipped'],
    ['gentle', 'wrong'],
    ['strong', 'skipped'],
    ['strong', 'wrong'],
  ] as const)('new child on %s, all four operations, every answer %s', (focus, missAs) => {
    const runs = Array.from({ length: 10 }, (_, k) => playFlat(k + 1, 0, { focus, missAs }));

    it('more than 6 distinct facts in 60 problems, and no fixed period-6 rotation in the last 30', () => {
      for (const picks of runs) {
        expect(new Set(picks.map((p) => p.fact)).size).toBeGreaterThan(6);
        const last = picks.slice(30);
        const periodic = last.every((p, k) => k < 6 || p.fact === last[k - 6].fact);
        expect(periodic).toBe(false);
      }
    });

    it('every chosen operation appears by problem 30', () => {
      for (const picks of runs) expect(new Set(picks.slice(0, 30).map((p) => p.op))).toEqual(new Set(ALL_OPS));
    });

    it('the hard cap and momentum hold except where the paused-introduction limit was binding', () => {
      for (const picks of runs) expectCapBrokenOnlyWhenRateLimited(picks, CAP[focus], true);
    });

    it(`at most 1 paused introduction in any ${W} problems, only while new facts are paused`, () => {
      for (const picks of runs) {
        expect(picks.some((p) => p.intro)).toBe(true);
        expectIntroRate(picks);
        expectIntrosWellFormed(picks);
      }
    });

    it('a paused introduction is a frontier fact of the operation with the fewest picks so far', () => {
      for (const picks of runs) {
        picks.forEach((p, k) => {
          if (!p.intro) return;
          const counts = new Map<Op, number>(ALL_OPS.map((o) => [o, 0]));
          for (const x of picks.slice(0, k)) counts.set(x.op, (counts.get(x.op) as number) + 1);
          expect(counts.get(p.op)).toBe(Math.min(...counts.values()));
          // the lowest unseen tier of its operation
          const pi = poolInfo(ALL_OPS);
          const i = pi.index.get(p.fact) as number;
          const unseen = pi.facts.filter((f, j) => f.op === p.op && p.state.stats[j].n === 0);
          expect(pi.facts[i].tier).toBe(Math.min(...unseen.map((f) => f.tier)));
        });
      }
    });
  });

  it('the hard cap holds in Countdown too (no momentum there)', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const picks = playFlat(seed, 0, { mode: 'countdown', n: 20, missAs: 'timed_out' });
      expectCapBrokenOnlyWhenRateLimited(picks, CAP.gentle, false);
      expectIntroRate(picks);
    }
  });

  it.each([
    [['div']],
    [['add', 'sub']],
    [['sub', 'mul']],
  ] as const)('%j: a struggling child still meets new facts, and ÷ 0 never appears', (ops) => {
    for (let seed = 1; seed <= 6; seed++) {
      const picks = playFlat(seed, 0, { ops, missAs: 'skipped' });
      expect(new Set(picks.map((p) => p.fact)).size).toBeGreaterThan(6);
      expect(new Set(picks.slice(0, 30).map((p) => p.op))).toEqual(new Set(ops));
      for (const p of picks) {
        const f = factFromId(p.fact);
        expect(ops as readonly Op[]).toContain(f.op);
        if (f.op === 'div') expect(f.row).not.toBe(0);
      }
      expectIntroRate(picks);
      expectCapBrokenOnlyWhenRateLimited(picks, CAP.gentle, true, true);
    }
  });

  it('over random subsets, seeds and accuracies: only chosen operations, no ÷ 0, the rate limit holds, deterministic (fast-check)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ALL_SUBSETS),
        fc.integer({ min: 0, max: 2 ** 31 }),
        fc.constantFrom(0, 0.3, 0.6, 0.9),
        fc.constantFrom<'gentle' | 'strong'>('gentle', 'strong'),
        (ops, seed, accuracy, focus) => {
          const picks = playFlat(seed, accuracy, { ops, focus, n: 50 });
          for (const p of picks) {
            const f = factFromId(p.fact);
            expect(ops).toContain(f.op);
            if (f.op === 'div') expect(f.row).not.toBe(0);
          }
          picks.forEach((p, k) => {
            for (let j = Math.max(0, k - P.repeatWindow); j < k; j++) if (p.intro) expect(picks[j].fact).not.toBe(p.fact);
          });
          expectIntroRate(picks);
          expectIntrosWellFormed(picks);
          const again = playFlat(seed, accuracy, { ops, focus, n: 50 });
          expect(again.map((p) => `${p.fact}:${p.reason}`)).toEqual(picks.map((p) => `${p.fact}:${p.reason}`));
          expect(JSON.stringify(again[again.length - 1].state)).toBe(JSON.stringify(picks[picks.length - 1].state));
        },
      ),
      { numRuns: 40 },
    );
  });

  it('when the rate limit blocks it, the old ladder runs (every fact new: the easiest fact)', () => {
    const config: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'gentle', ops: ['add'] };
    const s = sel.init({ config, stats: EMPTY_SNAPSHOT, rng: seedStream(3, 'child') }).state;
    const base = { ...s, warmupLeft: 0, newPaused: true };
    const free = sel.pick(base, { seq: 4, afterCountdown: false }, seedStream(3, 'child'));
    expect(free.pick.reason).toBe('new');
    expect(free.state.recent[0].intro).toBe(true);
    // a paused introduction 4 problems ago still blocks; 5 ago no longer does
    const blocked = { ...base, recent: [{ ...free.state.recent[0] }, ...[1, 2, 3].map((k) => ({ i: 100 + k, family: -k, hard: false, intro: false, known: false }))] };
    const b = sel.pick(blocked, { seq: 8, afterCountdown: false }, seedStream(3, 'child'));
    expect(b.pick.reason).toBe('new');
    expect(b.state.recent[b.state.recent.length - 1].intro).toBe(false);
    const open = { ...blocked, recent: [...blocked.recent, { i: 104, family: -4, hard: false, intro: false, known: false }] };
    const o = sel.pick(open, { seq: 9, afterCountdown: false }, seedStream(3, 'child'));
    expect(o.state.recent[o.state.recent.length - 1].intro).toBe(true);
  });

  it('a voided paused introduction is undone with the pick (§4.3 "Pause")', () => {
    const picks = playFlat(3, 0, { missAs: 'skipped' });
    const k = picks.findIndex((p) => p.intro);
    const before = picks[k].state;
    const p = sel.pick(before, { seq: k + 1, afterCountdown: false }, seedStream(9, 'child'));
    const v = sel.void(p.state, p.pick.fact, p.rng);
    expect(v.state.recent).toEqual(before.recent);
    expect(v.state.newShown).toBe(before.newShown);
  });
});

const timing = (outcome: Outcome): AttemptTiming =>
  outcome === 'right'
    ? { outcome, responseMs: 1800, firstKeyMs: 1200, keyPresses: 3, afterCountdown: false }
    : { outcome, responseMs: 2500, firstKeyMs: 1500, keyPresses: 3, afterCountdown: false };

describe('coverage floor counts only real introductions (§4.7, developer decision 2026-12-13)', () => {
  it('unseen facts shown in warm-up and confidence picks do not satisfy the floor', () => {
    const config: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'gentle', ops: ['mul'] };
    let s = sel.init({ config, stats: EMPTY_SNAPSHOT, rng: seedStream(5, 'child') }).state;
    let r = seedStream(5, 'child');
    // 3 warm-up (wrong, wrong, right: 2 misses start a confidence run), 3 confidence (right):
    // 6 unseen facts shown, 4 of them easy now, so a strict candidate always exists.
    const outcomes: Outcome[] = ['wrong', 'wrong', 'right', 'right', 'right', 'right'];
    const reasons: string[] = [];
    outcomes.forEach((o, k) => {
      const p = sel.pick(s, { seq: k + 1, afterCountdown: k === 0 }, r);
      reasons.push(p.pick.reason);
      r = p.rng;
      s = sel.record(p.state, p.pick.fact, timing(o));
    });
    expect(reasons).toEqual(['warmup', 'warmup', 'warmup', 'confidence', 'confidence', 'confidence']);
    expect(s.stats.filter((x) => x.n > 0)).toHaveLength(6);
    expect(s.newShown).toBe(0);

    // From problem 15, with new facts paused and nothing due, the floor introduces 2 facts.
    const paused = { ...s, newPaused: true, queue: [], confidenceLeft: 0 };
    const a = sel.pick(paused, { seq: 15, afterCountdown: false }, r);
    const ia = poolInfo(['mul']).index.get(a.pick.fact) as number;
    expect(a.pick.reason).toBe('new');
    expect(paused.stats[ia].n).toBe(0);
    const sa = sel.record(a.state, a.pick.fact, timing('right'));
    expect(sa.newShown).toBe(1);
    const b = sel.pick({ ...sa, newPaused: true, queue: [] }, { seq: 16, afterCountdown: false }, a.rng);
    expect(b.pick.reason).toBe('new');
    const sb = sel.record(b.state, b.pick.fact, timing('right'));
    expect(sb.newShown).toBe(2);
    // with 2 real introductions the floor is met
    const c = sel.pick({ ...sb, newPaused: true, queue: [] }, { seq: 17, afterCountdown: false }, b.rng);
    expect(c.pick.reason).not.toBe('new');
  });

  it('a coverage pick prefers the chosen operation with the fewest picks so far', () => {
    const config: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'gentle', ops: ['add', 'mul', 'div'] };
    let s = sel.init({ config, stats: EMPTY_SNAPSHOT, rng: seedStream(8, 'child') }).state;
    let r = seedStream(8, 'child');
    for (let k = 0; k < 3; k++) {
      const p = sel.pick(s, { seq: k + 1, afterCountdown: k === 0 }, r);
      r = p.rng;
      s = sel.record(p.state, p.pick.fact, timing('right'));
    }
    // the 3 warm-up picks are tier-1 + and × facts, never ÷ (its tiers start at 2)
    const pi = poolInfo(config.ops);
    expect(s.shown.some((n, i) => n > 0 && pi.facts[i].op === 'div')).toBe(false);
    const p = sel.pick({ ...s, newPaused: true, newShown: 0, queue: [] }, { seq: 15, afterCountdown: false }, r);
    expect(p.pick.reason).toBe('new');
    expect(factFromId(p.pick.fact).op).toBe('div');
  });
});

describe('flat-accuracy table (all four operations, Gentle, 40 seeds, 60 problems)', () => {
  it('a struggling child meets more facts, including − and ÷', () => {
    const rows = flatTable([0, 0.3, 0.5, 0.6, 0.8, 0.9]);
    if (process.env.FLAT_TABLE_LOG) process.stdout.write(`\n${flatTableMarkdown(rows)}\n`);
    const at = (a: number) => rows.find((x) => x.accuracy === a) as (typeof rows)[number];
    expect(at(0).distinct).toBeGreaterThan(6);
    for (const a of [0, 0.3, 0.5]) expect(at(a).subDiv).toBeGreaterThanOrEqual(4);
  });
});
