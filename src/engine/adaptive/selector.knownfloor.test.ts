// Known floor over forced picks (PLAN §4.3 "Bucket shares", §4.9 criterion 3; proposed with
// RULES_VERSION 2). The 20% known floor lives in the bucket shares, so forced picks bypassed it:
// in a game where m sits at 2, introductions and their two forced rehearsals each took up to
// ~100 of ~150 problems and known facts fell to 14-19% (patchy profile). While fewer than 2 of
// the last 10 problems were known facts and a known fact passes every constraint, the new bucket
// is not drawn.
import { practised, snapshotOf } from '../../../test/engine/adaptiveFixtures';
import { EMPTY_SNAPSHOT } from '../../../test/engine/flatLearner';
import type { GameConfig, Op } from '../game/types';
import { seedStream } from '../rng';
import { ADAPTIVE_PARAMS as P } from './params';
import { adaptiveSelector as sel, type AdaptiveState, type RecentPick } from './selector';

const config = (ops: readonly Op[]): GameConfig => ({ mode: 'sprint', durationSec: 180, focus: 'gentle', ops });

/** `n` recent picks that match no pool fact, `known` of them known (the newest ones). */
const recent = (n: number, known: number): RecentPick[] =>
  Array.from({ length: n }, (_, k) => ({ i: -1 - k, family: -1 - k, hard: false, intro: false, known: k >= n - known }));

/** Reasons of one pick from `s` over many seeds (seq 5: no coverage floor yet). */
function reasons(s: AdaptiveState): Set<string> {
  const out = new Set<string>();
  for (let seed = 1; seed <= 200; seed++) out.add(sel.pick(s, { seq: 5, afterCountdown: false }, seedStream(seed, 'child')).pick.reason);
  return out;
}

describe('known floor over forced picks (§4.3)', () => {
  // × rows 0-6 known (5 right answers each), rows 7-12 never seen; m at its top.
  const practisedChild = (): AdaptiveState => {
    const snap = snapshotOf({ mul: practised('mul', 5).filter((r) => r.fact_row <= 6) });
    const s = sel.init({ config: config(['mul']), stats: snap, rng: seedStream(1, 'child') }).state;
    return { ...s, warmupLeft: 0, m: P.mMax };
  };

  it('fewer than 2 known in the last 10, a known fact available: no new-bucket pick', () => {
    const r = reasons({ ...practisedChild(), recent: recent(P.knownFloorWindow, 1) });
    expect(r.has('new')).toBe(false);
    expect(r.has('known')).toBe(true);
  });

  it('2 known in the last 10, or fewer than 10 problems so far: new facts are drawn as before', () => {
    expect(reasons({ ...practisedChild(), recent: recent(P.knownFloorWindow, 2) }).has('new')).toBe(true);
    expect(reasons({ ...practisedChild(), recent: recent(P.knownFloorWindow - 1, 0) }).has('new')).toBe(true);
  });

  it('with no known fact available (a new child), new facts are still drawn', () => {
    const s = sel.init({ config: config(['add']), stats: EMPTY_SNAPSHOT, rng: seedStream(1, 'child') }).state;
    expect(reasons({ ...s, warmupLeft: 0, recent: recent(P.knownFloorWindow, 0) }).has('new')).toBe(true);
  });

  it('a pick records whether its fact was known, and void restores it', () => {
    const s = practisedChild();
    const p = sel.pick(s, { seq: 5, afterCountdown: false }, seedStream(4, 'child'));
    const last = p.state.recent[p.state.recent.length - 1];
    expect(last.known).toBe(s.stats[last.i].bucket === 'known');
    expect(sel.void(p.state, p.pick.fact, p.rng).state.recent).toEqual(s.recent);
  });
});
