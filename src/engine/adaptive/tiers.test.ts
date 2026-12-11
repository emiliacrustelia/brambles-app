// Cold-start tiers and priors (PLAN §4.7) and twin/inverse families (§4.3).
import * as fc from 'fast-check';

import { makeFact, poolFor } from '../facts';
import { addTier, digitsOf, familyKey, familyPair, mulTier, tierOf, tierPrior, type Tier } from './tiers';

const f = (op: 'add' | 'sub' | 'mul' | 'div', row: number, col: number) => makeFact(op, row, col);

describe('§4.7 tier table', () => {
  it.each<[number, number, Tier]>([
    [0, 7, 1],
    [9, 1, 1],
    [2, 9, 2],
    [10, 12, 2],
    [6, 6, 2],
    [3, 4, 3],
    [7, 3, 3],
    [9, 9, 2], // doubles are tier 2 before "sum 11-18"
    [8, 5, 4],
    [9, 7, 4],
    [11, 3, 5],
    [12, 9, 5],
  ])('a + b: %i + %i is tier %i', (a, b, t) => {
    expect(addTier(a, b)).toBe(t);
    expect(tierOf(f('add', a, b))).toBe(t);
  });

  it.each<[number, number, Tier]>([
    [0, 12, 1],
    [1, 7, 1],
    [2, 8, 2],
    [5, 11, 2],
    [10, 3, 2],
    [7, 7, 3],
    [3, 8, 3],
    [9, 12, 3],
    [4, 7, 4],
    [11, 6, 4],
    [6, 7, 5],
    [8, 12, 5],
  ])('a × b: %i × %i is tier %i', (a, b, t) => {
    expect(mulTier(a, b)).toBe(t);
    expect(tierOf(f('mul', a, b))).toBe(t);
  });

  it('− and ÷ take their family tier plus one, capped at 5', () => {
    // sub: row = b (taken away), col = a (answer): (a + b) − b follows a + b.
    expect(tierOf(f('sub', 0, 7))).toBe(2); // 7 − 0 from 7 + 0 (tier 1)
    expect(tierOf(f('sub', 4, 3))).toBe(4); // 7 − 4 from 3 + 4 (tier 3)
    expect(tierOf(f('sub', 3, 11))).toBe(5); // 14 − 3 from 11 + 3 (tier 5, capped)
    // div: row = b (divisor), col = a (quotient): (a × b) ÷ b follows a × b.
    expect(tierOf(f('div', 1, 9))).toBe(2);
    expect(tierOf(f('div', 4, 7))).toBe(5); // 28 ÷ 4 from 7 × 4 (tier 4)
    expect(tierOf(f('div', 8, 7))).toBe(5); // 56 ÷ 8 from 7 × 8 (tier 5, capped)
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 12 }), fc.integer({ min: 1, max: 12 }), (a, b) => {
        expect(tierOf(f('sub', b, a))).toBe(Math.min(5, addTier(a, b) + 1));
        expect(tierOf(f('div', b, a))).toBe(Math.min(5, mulTier(a, b) + 1));
      }),
    );
  });

  it('priors are 0.90, 0.85, 0.75, 0.65, 0.55 for tiers 1-5', () => {
    expect([1, 2, 3, 4, 5].map((t) => tierPrior(t as Tier))).toEqual([0.9, 0.85, 0.75, 0.65, 0.55]);
  });

  it('every fact of the full pool has a tier 1-5', () => {
    for (const id of poolFor(['add', 'sub', 'mul', 'div'])) {
      const [op, r, c] = id.split(':');
      const t = tierOf(makeFact(op as 'add', Number(r), Number(c)));
      expect(t).toBeGreaterThanOrEqual(1);
      expect(t).toBeLessThanOrEqual(5);
    }
  });
});

describe('§4.3 twins and inverses', () => {
  it('7 × 8, 8 × 7, 56 ÷ 8 and 56 ÷ 7 share one family; 7 × 9 does not', () => {
    const k = familyKey(f('mul', 7, 8));
    expect(familyKey(f('mul', 8, 7))).toBe(k);
    expect(familyKey(f('div', 8, 7))).toBe(k);
    expect(familyKey(f('div', 7, 8))).toBe(k);
    expect(familyKey(f('mul', 7, 9))).not.toBe(k);
  });

  it('3 + 5, 5 + 3, 8 − 5 and 8 − 3 share one family, apart from × and ÷', () => {
    const k = familyKey(f('add', 3, 5));
    expect(familyKey(f('add', 5, 3))).toBe(k);
    expect(familyKey(f('sub', 5, 3))).toBe(k);
    expect(familyKey(f('sub', 3, 5))).toBe(k);
    expect(familyKey(f('mul', 3, 5))).not.toBe(k);
  });

  it('familyPair recovers (a, b) for every operation', () => {
    expect(familyPair(f('sub', 4, 3))).toEqual({ a: 3, b: 4 });
    expect(familyPair(f('div', 8, 7))).toEqual({ a: 7, b: 8 });
    expect(familyPair(f('add', 4, 3))).toEqual({ a: 4, b: 3 });
  });

  it('digits of an answer', () => {
    expect([0, 9, 10, 99, 100, 144].map(digitsOf)).toEqual([1, 1, 2, 2, 3, 3]);
  });
});
