import * as fc from 'fast-check';

import { POINTS, accuracy, accuracyPct, formatAccuracy, pointsFor, score } from './scoring';

describe('scoring (§2.1, S11)', () => {
  it.each([
    ['right', 3],
    ['wrong', -1],
    ['skipped', 0],
    ['timed_out', 0],
  ] as const)('%s scores %i', (outcome, points) => {
    expect(pointsFor(outcome)).toBe(points);
    expect(POINTS[outcome]).toBe(points);
  });

  it('score = 3 × right − wrong, and can be negative', () => {
    expect(score(0, 0)).toBe(0);
    expect(score(10, 2)).toBe(28);
    expect(score(0, 3)).toBe(-3);
    expect(score(1, 5)).toBe(-2);
  });

  it('score equals the sum of per-outcome points for any sequence', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom('right', 'wrong', 'skipped', 'timed_out' as const)), (outcomes) => {
        const sum = outcomes.reduce((n, o) => n + pointsFor(o), 0);
        const r = outcomes.filter((o) => o === 'right').length;
        const w = outcomes.filter((o) => o === 'wrong').length;
        expect(score(r, w)).toBe(sum);
      }),
    );
  });

  it('accuracy = right / (right + wrong), "—" when right + wrong = 0', () => {
    expect(accuracy(0, 0)).toBeNull();
    expect(formatAccuracy(0, 0)).toBe('—');
    expect(accuracy(3, 1)).toBe(0.75);
    expect(formatAccuracy(3, 1)).toBe('75%');
    expect(formatAccuracy(2, 1)).toBe('67%');
    expect(formatAccuracy(5, 0)).toBe('100%');
    expect(formatAccuracy(0, 4)).toBe('0%');
  });

  it('never shows 100% with a wrong answer or 0% with a right one', () => {
    expect(accuracyPct(999, 1)).toBe(99);
    expect(accuracyPct(1, 999)).toBe(1);
    fc.assert(
      fc.property(fc.nat(5000), fc.nat(5000), (r, w) => {
        const p = accuracyPct(r, w);
        if (r + w === 0) return p === null;
        if (p === null) return false;
        return p >= 0 && p <= 100 && (p === 100) === (w === 0) && (p === 0) === (r === 0);
      }),
    );
  });
});
