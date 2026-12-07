// The shuffle bag (PLAN §3.2, S9, A6, A9): the Selector for Practice focus Off. Pure: every
// method takes plain-data state and an RngState from the 'child' stream and returns new ones.
// Arrays inside the state are never mutated after they are built, so states can share them.
import { poolFor } from './facts';
import type { FactId } from './game/types';
import type { RngState } from './ports';
import { intBelow } from './rng';
import type { PickContext, Selector, SelectorInit } from './selector';

export interface BagState {
  /** Every fact of the chosen operations, canonical order (§3.2 step 1). Never changes. */
  readonly pool: readonly FactId[];
  /** This cycle's draw order; `order[next]` is the next pick. */
  readonly order: readonly FactId[];
  readonly next: number;
  /** The fact picked last and not voided: a draw never starts with it (§3.2 step 3). */
  readonly last: FactId | null;
  /** The pick before `last`, restored when `last` is voided. */
  readonly prev: FactId | null;
}

/** Facts still to draw this cycle, in order. */
export function remainingOf(state: BagState): FactId[] {
  return state.order.slice(state.next);
}

/** Fisher–Yates (Durstenfeld) on a copy, drawing from the child stream (§3.2 step 2). */
export function shuffle<T>(items: readonly T[], rng: RngState): { items: T[]; rng: RngState } {
  const a = items.slice();
  let r = rng;
  for (let i = a.length - 1; i > 0; i--) {
    const d = intBelow(r, i + 1);
    r = d.state;
    const j = d.value;
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return { items: a, rng: r };
}

/**
 * §3.2 steps 3 and 4. A draw takes the next fact of the bag, refilling and reshuffling when it
 * is empty. If that fact equals the fact just shown (after a refill, or after a void), it is
 * swapped with a random later position, so a fact never shows twice in a row. Within one cycle
 * no fact repeats. A voided fact goes back at a random position of the remaining bag, uniform
 * over its length + 1 slots (so it may be the very next pick).
 */
export const bagSelector: Selector<BagState> = {
  kind: 'bag',

  init({ config, rng }: SelectorInit) {
    const pool = poolFor(config.ops);
    const s = shuffle(pool, rng);
    return { state: { pool, order: s.items, next: 0, last: null, prev: null }, rng: s.rng };
  },

  pick(state: BagState, _ctx: PickContext, rng: RngState) {
    let r = rng;
    let order = state.order;
    let next = state.next;
    if (next >= order.length) {
      const s = shuffle(state.pool, r);
      order = s.items;
      next = 0;
      r = s.rng;
    }
    const left = order.length - next;
    if (left > 1 && order[next] === state.last) {
      const d = intBelow(r, left - 1);
      r = d.state;
      const j = next + 1 + d.value;
      const copy = order === state.order ? order.slice() : (order as FactId[]);
      const t = copy[next];
      copy[next] = copy[j];
      copy[j] = t;
      order = copy;
    }
    const fact = order[next];
    return {
      pick: { fact, reason: 'bag' as const },
      state: { pool: state.pool, order, next: next + 1, last: fact, prev: state.last },
      rng: r,
    };
  },

  record(state: BagState) {
    return state;
  },

  void(state: BagState, fact: FactId, rng: RngState) {
    const remaining = remainingOf(state);
    let r = rng;
    let at = 0;
    if (remaining.length > 0) {
      const d = intBelow(r, remaining.length + 1);
      r = d.state;
      at = d.value;
    }
    remaining.splice(at, 0, fact);
    const voidedLast = fact === state.last;
    return {
      state: {
        pool: state.pool,
        order: remaining,
        next: 0,
        last: voidedLast ? state.prev : state.last,
        prev: voidedLast ? null : state.prev,
      },
      rng: r,
    };
  },
};
