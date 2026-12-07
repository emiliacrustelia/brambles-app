import * as fc from 'fast-check';

import { ALL_SUBSETS } from '../../test/engine/subsets';
import { OPS_ORDER, factFromId, factId, isValidCell, makeFact, poolFor, poolSize } from './facts';

describe('makeFact (§3.1)', () => {
  it.each([
    ['add', 12, 9, 12, 9, 21],
    ['sub', 9, 12, 21, 9, 12],
    ['mul', 7, 8, 7, 8, 56],
    ['div', 8, 7, 56, 8, 7],
    ['sub', 0, 0, 0, 0, 0],
    ['div', 1, 0, 0, 1, 0],
    ['mul', 12, 12, 12, 12, 144],
  ] as const)('%s row %i col %i shows %i ? %i = %i', (op, row, col, left, right, answer) => {
    expect(makeFact(op, row, col)).toEqual({ op, row, col, left, right, answer });
  });

  it('rejects divisor 0', () => {
    expect(() => makeFact('div', 0, 5)).toThrow(RangeError);
  });

  it('round-trips row and col through factId and factFromId', () => {
    fc.assert(
      fc.property(fc.constantFrom(...OPS_ORDER), fc.integer({ min: 0, max: 12 }), fc.integer({ min: 0, max: 12 }), (op, row, col) => {
        fc.pre(!(op === 'div' && row === 0));
        const f = makeFact(op, row, col);
        expect(factId(f)).toBe(`${op}:${row}:${col}`);
        expect(factFromId(factId(f))).toEqual(f);
      }),
    );
  });

  it('factFromId rejects malformed ids', () => {
    for (const bad of ['div:0:3', 'add:13:0', 'add:1', 'pow:1:1', 'add:1.5:2', 'add:-1:2', 'add:1:2:3']) {
      expect(() => factFromId(bad as never)).toThrow(RangeError);
    }
  });

  it('isValidCell matches the §3.1 table', () => {
    expect(isValidCell('div', 0, 0)).toBe(false);
    expect(isValidCell('div', 1, 0)).toBe(true);
    expect(isValidCell('add', 12, 12)).toBe(true);
    expect(isValidCell('add', 12, 13)).toBe(false);
  });
});

describe('pools (§3.1, §3.2 step 1)', () => {
  it.each(ALL_SUBSETS.map((s) => [s.join('+'), s] as const))('%s has the summed pool size and valid facts', (_name, ops) => {
    const pool = poolFor(ops);
    expect(pool.length).toBe(ops.reduce((n, op) => n + poolSize(op), 0));
    expect(new Set(pool).size).toBe(pool.length);
    for (const id of pool) {
      const f = factFromId(id);
      expect(ops).toContain(f.op);
      if (f.op === 'sub' || f.op === 'div') {
        expect(f.answer).toBeGreaterThanOrEqual(0);
        expect(f.answer).toBeLessThanOrEqual(12);
      }
      if (f.op === 'div') {
        expect(f.right).toBeGreaterThanOrEqual(1);
        expect(f.left).toBe(f.right * f.answer);
      }
      if (f.op === 'sub') expect(f.left - f.right).toBe(f.answer);
    }
  });

  it('per-operation sizes are 169 / 169 / 169 / 156 and all four make 663', () => {
    expect(OPS_ORDER.map((op) => poolFor([op]).length)).toEqual([169, 169, 169, 156]);
    expect(poolFor(OPS_ORDER).length).toBe(663);
  });

  it('ignores the order operations were picked in', () => {
    expect(poolFor(['div', 'add'])).toEqual(poolFor(['add', 'div']));
  });
});
