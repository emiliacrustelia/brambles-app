import * as fc from 'fast-check';

import { ALL_SUBSETS } from '../../test/engine/subsets';
import { type BagState, bagSelector, remainingOf, shuffle } from './bag';
import { poolFor } from './facts';
import type { FactId, GameConfig, Op } from './game/types';
import type { RngState } from './ports';
import { seedStream } from './rng';

const stats = { startedAt: 0, byOp: {} };
const cfg = (ops: readonly Op[]): GameConfig => ({ mode: 'sprint', durationSec: 180, focus: 'off', ops });
const ctx = { seq: 1, afterCountdown: false };

function start(ops: readonly Op[], seed: number): { s: BagState; r: RngState } {
  const { state, rng } = bagSelector.init({ config: cfg(ops), stats, rng: seedStream(seed, 'child') });
  return { s: state, r: rng };
}

function draw(ops: readonly Op[], seed: number, n: number): FactId[] {
  let { s, r } = start(ops, seed);
  const out: FactId[] = [];
  for (let i = 0; i < n; i++) {
    const p = bagSelector.pick(s, ctx, r);
    expect(p.pick.reason).toBe('bag');
    out.push(p.pick.fact);
    s = p.state;
    r = p.rng;
  }
  return out;
}

describe('shuffle', () => {
  it('is a permutation and does not mutate its input', () => {
    fc.assert(
      fc.property(fc.array(fc.integer(), { maxLength: 50 }), fc.integer(), (xs, seed) => {
        const before = xs.slice();
        const { items } = shuffle(xs, seedStream(seed, 'child'));
        expect(xs).toEqual(before);
        expect(items.slice().sort()).toEqual(xs.slice().sort());
      }),
    );
  });
});

describe('shuffle bag (§3.2, S9, A9)', () => {
  it.each(ALL_SUBSETS.map((s) => [s.join('+'), s] as const))('%s: each cycle holds every fact exactly once', (_n, ops) => {
    const pool = poolFor(ops);
    const seq = draw(ops, 1234, pool.length * 2);
    expect(seq.slice(0, pool.length).sort()).toEqual(pool.slice().sort());
    expect(seq.slice(pool.length).sort()).toEqual(pool.slice().sort());
  });

  it('never repeats a fact twice in a row across 50 refills (fast-check over seeds and subsets)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 32 - 1 }), fc.constantFrom(...ALL_SUBSETS), (seed, ops) => {
        const n = poolFor(ops).length;
        const seq = draw(ops, seed, n * 50 + 1);
        for (let i = 1; i < seq.length; i++) {
          if (seq[i] === seq[i - 1]) return false;
        }
        // Every cycle is still a permutation of the pool.
        for (let c = 0; c < 50; c++) {
          if (new Set(seq.slice(c * n, (c + 1) * n)).size !== n) return false;
        }
        return true;
      }),
      { numRuns: 25 },
    );
  });

  it('the same seed gives the same sequence; different seeds differ', () => {
    expect(draw(['add', 'mul'], 99, 400)).toEqual(draw(['add', 'mul'], 99, 400));
    expect(draw(['add', 'mul'], 99, 400)).not.toEqual(draw(['add', 'mul'], 100, 400));
  });

  it('a refilled bag never starts with the fact just shown (forced case)', () => {
    // A state whose cycle is over, with `last` set to the first fact the reshuffle will give.
    const pool = poolFor(['div']);
    for (let seed = 0; seed < 100; seed++) {
      const r = seedStream(seed, 'child');
      const first = shuffle(pool, r).items[0];
      const s: BagState = { pool, order: pool, next: pool.length, last: first, prev: null };
      const p = bagSelector.pick(s, ctx, r);
      expect(p.pick.fact).not.toBe(first);
      expect(remainingOf(p.state)).toContain(first);
      expect(remainingOf(p.state).length).toBe(pool.length - 1);
    }
  });

  it('record leaves the bag unchanged (the bag ignores outcomes)', () => {
    const { s } = start(['add'], 5);
    expect(
      bagSelector.record(s, 'add:1:1', { outcome: 'wrong', responseMs: 1, firstKeyMs: null, keyPresses: 0, afterCountdown: false }),
    ).toBe(s);
  });

  it('a voided fact goes back into the remaining bag and is shown again this cycle (A6, §3.2 step 4)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 32 - 1 }), fc.integer({ min: 1, max: 155 }), (seed, k) => {
        const ops: Op[] = ['div'];
        let { s, r } = start(ops, seed);
        const shown: FactId[] = [];
        for (let i = 0; i < k; i++) {
          const p = bagSelector.pick(s, ctx, r);
          shown.push(p.pick.fact);
          s = p.state;
          r = p.rng;
        }
        const voided = shown.pop() as FactId;
        const v = bagSelector.void(s, voided, r);
        s = v.state;
        r = v.rng;
        expect(remainingOf(s)).toContain(voided);
        expect(remainingOf(s).length).toBe(156 - shown.length);
        // The rest of the cycle completes the pool exactly once, with no fact twice in a row.
        const rest: FactId[] = [];
        for (let i = 0; i < 156 - shown.length; i++) {
          const p = bagSelector.pick(s, ctx, r);
          rest.push(p.pick.fact);
          s = p.state;
          r = p.rng;
        }
        expect([...shown, ...rest].sort()).toEqual(poolFor(ops).slice().sort());
        const all = [...shown, ...rest];
        for (let i = 1; i < all.length; i++) expect(all[i]).not.toBe(all[i - 1]);
      }),
      { numRuns: 50 },
    );
  });

  it('voiding the last fact of a cycle makes it the only remaining one; voiding an unpicked fact keeps `last`', () => {
    const pool = poolFor(['add']);
    const s: BagState = { pool, order: pool, next: pool.length, last: 'add:0:5', prev: 'add:0:4' };
    const v = bagSelector.void(s, 'add:0:5', seedStream(1, 'child'));
    expect(remainingOf(v.state)).toEqual(['add:0:5']);
    expect(v.state.last).toBe('add:0:4');
    expect(v.rng).toEqual(seedStream(1, 'child')); // no choice, no draw
    const w = bagSelector.void(s, 'add:3:3', seedStream(1, 'child'));
    expect(w.state.last).toBe('add:0:5');
    expect(w.state.prev).toBe('add:0:4');
  });

  it('after a void at a refill boundary, the next pick still avoids the fact shown before', () => {
    // Shown: Z (end of cycle 1), then Y (first of cycle 2), then Y is voided. The next pick
    // must not be Z, even if Z is second in the new bag.
    const pool = poolFor(['div']);
    const Z = pool[0];
    const Y = pool[1];
    const order = [Y, Z, ...pool.slice(2)];
    const s: BagState = { pool, order, next: 1, last: Y, prev: Z };
    for (let seed = 0; seed < 200; seed++) {
      const v = bagSelector.void(s, Y, seedStream(seed, 'child'));
      const p = bagSelector.pick(v.state, ctx, v.rng);
      expect(p.pick.fact).not.toBe(Z);
    }
  });

  it('never mutates the state it is given', () => {
    const { s, r } = start(['sub'], 3);
    const frozen = JSON.stringify(s);
    bagSelector.pick(s, ctx, r);
    bagSelector.void(s, s.order[0], r);
    expect(JSON.stringify(s)).toBe(frozen);
  });
});
