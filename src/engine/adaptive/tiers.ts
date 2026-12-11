// Cold-start tiers and priors (PLAN §4.7) and the twin/inverse families of §4.3 constraints.
import type { Fact, Op } from '../game/types';
import { ADAPTIVE_PARAMS } from './params';

export type Tier = 1 | 2 | 3 | 4 | 5;

const has = (a: number, b: number, set: readonly number[]) => set.includes(a) || set.includes(b);

/** §4.7 tier of a + b (the first matching row wins). */
export function addTier(a: number, b: number): Tier {
  if (has(a, b, [0, 1])) return 1;
  if (has(a, b, [2, 10]) || a === b) return 2;
  if (a + b <= 10) return 3;
  if (a <= 9 && b <= 9 && a + b >= 11 && a + b <= 18) return 4;
  return 5;
}

/** §4.7 tier of a × b (the first matching row wins). */
export function mulTier(a: number, b: number): Tier {
  if (has(a, b, [0, 1])) return 1;
  if (has(a, b, [2, 5, 10])) return 2;
  if (a === b || has(a, b, [3, 9])) return 3;
  if (has(a, b, [4, 11])) return 4;
  return 5;
}

/**
 * The (a, b) family pair of a fact: a + b for + and −, a × b for × and ÷ (§3.1: a − fact is
 * (a + b) − b with row = b and col = a; a ÷ fact is (a × b) ÷ b with row = b and col = a).
 */
export function familyPair(f: Pick<Fact, 'op' | 'row' | 'col'>): { a: number; b: number } {
  return f.op === 'add' || f.op === 'mul' ? { a: f.row, b: f.col } : { a: f.col, b: f.row };
}

/**
 * §4.7: + and × by the table; a − or ÷ fact takes its family's tier plus one, capped at 5.
 */
export function tierOf(f: Pick<Fact, 'op' | 'row' | 'col'>): Tier {
  const { a, b } = familyPair(f);
  switch (f.op) {
    case 'add':
      return addTier(a, b);
    case 'mul':
      return mulTier(a, b);
    case 'sub':
      return Math.min(5, addTier(a, b) + 1) as Tier;
    case 'div':
      return Math.min(5, mulTier(a, b) + 1) as Tier;
  }
}

/** p_tier (§4.7). */
export function tierPrior(t: Tier): number {
  return ADAPTIVE_PARAMS.tierPrior[t - 1];
}

const FAMILY_BASE: Record<Op, number> = { add: 0, sub: 0, mul: 1000, div: 1000 };

/**
 * A number shared by a fact, its twin and its inverses (§4.3): 7 × 8, 8 × 7, 56 ÷ 8 and 56 ÷ 7
 * share one; so do 3 + 5, 5 + 3, 8 − 5 and 8 − 3. + and − never share with × and ÷.
 */
export function familyKey(f: Pick<Fact, 'op' | 'row' | 'col'>): number {
  const { a, b } = familyPair(f);
  return FAMILY_BASE[f.op] + Math.min(a, b) * 13 + Math.max(a, b);
}

/** Number of digits in an answer 0–144 (§4.2 typing correction). */
export function digitsOf(answer: number): number {
  return answer < 10 ? 1 : answer < 100 ? 2 : 3;
}
