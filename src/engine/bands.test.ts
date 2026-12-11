import * as fc from 'fast-check';

import {
  MAX_ANSWER,
  MULTI_DIGIT_BANDS,
  ONE_DIGIT_BANDS,
  familiarityBands,
  familiarityLevel,
  type FamiliarityBands,
} from './bands';
import { makeFact } from './facts';

const asArray = (b: FamiliarityBands) => [b.level5BelowMs, b.level4BelowMs, b.level3BelowMs, b.level2BelowMs];

describe('familiarity bands (§7.4, A14, client decision 2026-12-11)', () => {
  it('one-digit answers use the plan bands 2 / 3 / 5 / 8 s', () => {
    expect(asArray(ONE_DIGIT_BANDS)).toEqual([2000, 3000, 5000, 8000]);
  });

  it('answers with 2 or more digits use 1.5 × : 3 / 4.5 / 7.5 / 12 s', () => {
    expect(asArray(MULTI_DIGIT_BANDS)).toEqual([3000, 4500, 7500, 12000]);
    expect(asArray(MULTI_DIGIT_BANDS)).toEqual(asArray(ONE_DIGIT_BANDS).map((ms) => ms * 1.5));
  });

  it.each([
    [0, ONE_DIGIT_BANDS],
    [9, ONE_DIGIT_BANDS],
    [10, MULTI_DIGIT_BANDS],
    [99, MULTI_DIGIT_BANDS],
    [100, MULTI_DIGIT_BANDS],
    [144, MULTI_DIGIT_BANDS],
  ])('answer %i picks the right bands (9/10 boundary, 0 and 144)', (answer, bands) => {
    expect(familiarityBands(answer)).toEqual(bands);
  });

  it('accepts a Fact and reads its correct answer, not its operands', () => {
    expect(familiarityBands(makeFact('mul', 3, 3))).toEqual(ONE_DIGIT_BANDS); // 3 × 3 = 9
    expect(familiarityBands(makeFact('add', 5, 5))).toEqual(MULTI_DIGIT_BANDS); // 5 + 5 = 10
    expect(familiarityBands(makeFact('mul', 12, 12))).toEqual(MULTI_DIGIT_BANDS); // 144
    expect(familiarityBands(makeFact('mul', 0, 12))).toEqual(ONE_DIGIT_BANDS); // 0
    expect(familiarityBands(makeFact('div', 12, 9))).toEqual(ONE_DIGIT_BANDS); // 108 ÷ 12 = 9
    expect(familiarityBands(makeFact('sub', 2, 10))).toEqual(MULTI_DIGIT_BANDS); // 12 − 2 = 10
  });

  it.each([-1, 145, 9.5, Number.NaN, Infinity])('rejects %p with a RangeError', (bad) => {
    expect(() => familiarityBands(bad)).toThrow(RangeError);
  });

  it('every fact of every operation has an answer in range', () => {
    for (const op of ['add', 'sub', 'mul', 'div'] as const) {
      for (let row = op === 'div' ? 1 : 0; row <= 12; row++) {
        for (let col = 0; col <= 12; col++) {
          expect(() => familiarityBands(makeFact(op, row, col))).not.toThrow();
        }
      }
    }
    expect(MAX_ANSWER).toBe(144);
  });

  it.each([
    [1999, 5],
    [2000, 4],
    [2999, 4],
    [3000, 3],
    [4999, 3],
    [5000, 2],
    [7999, 2],
    [8000, 1],
    [60000, 1],
  ] as const)('one digit: %i ms is level %i (upper bounds exclusive, as §7.4)', (ms, level) => {
    expect(familiarityLevel(ms, familiarityBands(7))).toBe(level);
  });

  it.each([
    [2999, 5],
    [3000, 4],
    [4499, 4],
    [4500, 3],
    [7499, 3],
    [7500, 2],
    [11999, 2],
    [12000, 1],
  ] as const)('two or more digits: %i ms is level %i', (ms, level) => {
    expect(familiarityLevel(ms, familiarityBands(56))).toBe(level);
  });

  it('the same median at the 9/10 boundary can be a level faster for the two-digit answer', () => {
    expect(familiarityLevel(2500, familiarityBands(9))).toBe(4);
    expect(familiarityLevel(2500, familiarityBands(10))).toBe(5);
  });

  it('level never rises as the median grows, and multi-digit is never below one-digit', () => {
    fc.assert(
      fc.property(fc.nat(30000), fc.nat(30000), (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        for (const bands of [ONE_DIGIT_BANDS, MULTI_DIGIT_BANDS]) {
          expect(familiarityLevel(hi, bands)).toBeLessThanOrEqual(familiarityLevel(lo, bands));
        }
        expect(familiarityLevel(a, MULTI_DIGIT_BANDS)).toBeGreaterThanOrEqual(familiarityLevel(a, ONE_DIGIT_BANDS));
      }),
    );
  });

  it('the band objects are frozen', () => {
    expect(Object.isFrozen(ONE_DIGIT_BANDS)).toBe(true);
    expect(Object.isFrozen(MULTI_DIGIT_BANDS)).toBe(true);
  });
});
