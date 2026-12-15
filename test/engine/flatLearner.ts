// A flat-accuracy child for the adaptive selector (PLAN §4.4, §4.7; developer decision
// 2026-12-13): every answer is right with the same probability, whatever the fact. Used by the
// paused-introduction tests and the "distinct facts and − / ÷ picks" table.
import { adaptiveSelector as sel, poolInfo, type AdaptiveState } from '@/engine/adaptive/selector';
import { factFromId } from '@/engine/facts';
import type { FactId, GameConfig, Op, Outcome, PickReason } from '@/engine/game/types';
import { uniform, seedStream } from '@/engine/rng';
import type { AttemptTiming, FactStatsSnapshot } from '@/engine/selector';

export const ALL_OPS: readonly Op[] = ['add', 'sub', 'mul', 'div'];
export const EMPTY_SNAPSHOT: FactStatsSnapshot = { startedAt: Date.UTC(2027, 0, 10, 16), byOp: {} };

export interface FlatPick {
  readonly fact: FactId;
  readonly op: Op;
  readonly reason: PickReason;
  /** p̂ < 0.7 when picked. */
  readonly hard: boolean;
  /** Seen before this pick (in an earlier game or earlier in this one). */
  readonly seen: boolean;
  /** A paused introduction (§4.4 "Live band"): the pick's recent entry carries the flag. */
  readonly intro: boolean;
  /** The selector state just before this pick. */
  readonly state: AdaptiveState;
}

const timingOf = (outcome: Outcome, afterCountdown: boolean): AttemptTiming =>
  outcome === 'right'
    ? { outcome, responseMs: 1800, firstKeyMs: 1200, keyPresses: 3, afterCountdown }
    : { outcome, responseMs: 2500, firstKeyMs: outcome === 'wrong' ? 1500 : null, keyPresses: outcome === 'wrong' ? 3 : 0, afterCountdown };

/**
 * Plays `n` problems for a new child. `accuracy` is the chance of a right answer (drawn from its
 * own stream, so the child stream is the selector's alone); a miss is `missAs`.
 */
export function playFlat(
  seed: number,
  accuracy: number,
  opts: { n?: number; focus?: 'gentle' | 'strong'; ops?: readonly Op[]; missAs?: Outcome; mode?: 'sprint' | 'countdown' } = {},
): FlatPick[] {
  const n = opts.n ?? 60;
  const ops = opts.ops ?? ALL_OPS;
  const config: GameConfig =
    opts.mode === 'countdown'
      ? { mode: 'countdown', perProblemSec: 5, focus: opts.focus ?? 'gentle', ops }
      : { mode: 'sprint', durationSec: 600, focus: opts.focus ?? 'gentle', ops };
  const init = sel.init({ config, stats: EMPTY_SNAPSHOT, rng: seedStream(seed, 'child') });
  let s = init.state;
  let r = init.rng;
  let child = seedStream(seed, 'flat-learner');
  const pi = poolInfo(ops);
  const out: FlatPick[] = [];
  for (let seq = 1; seq <= n; seq++) {
    const p = sel.pick(s, { seq, afterCountdown: seq === 1 }, r);
    const i = pi.index.get(p.pick.fact) as number;
    const intro = p.state.recent[p.state.recent.length - 1]?.intro === true;
    out.push({ fact: p.pick.fact, op: factFromId(p.pick.fact).op, reason: p.pick.reason, hard: s.stats[i].p < 0.7, seen: s.stats[i].n > 0, intro, state: s });
    r = p.rng;
    const u = uniform(child);
    child = u.state;
    const outcome: Outcome = u.value < accuracy ? 'right' : (opts.missAs ?? 'wrong');
    s = sel.record(p.state, p.pick.fact, timingOf(outcome, seq === 1));
  }
  return out;
}

const median = (xs: readonly number[]): number => {
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 === 1 ? a[m] : (a[m - 1] + a[m]) / 2;
};

export interface FlatRow {
  readonly accuracy: number;
  readonly distinct: number;
  readonly subDiv: number;
}

/** Median distinct facts and median − / ÷ picks in `n` problems over `seeds` seeds (all four ops). */
export function flatTable(accuracies: readonly number[], seeds = 40, focus: 'gentle' | 'strong' = 'gentle', n = 60): FlatRow[] {
  return accuracies.map((accuracy) => {
    const distinct: number[] = [];
    const subDiv: number[] = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const picks = playFlat(seed, accuracy, { n, focus });
      distinct.push(new Set(picks.map((p) => p.fact)).size);
      subDiv.push(picks.filter((p) => p.op === 'sub' || p.op === 'div').length);
    }
    return { accuracy, distinct: median(distinct), subDiv: median(subDiv) };
  });
}

export function flatTableMarkdown(rows: readonly FlatRow[]): string {
  return [
    '| flat accuracy | distinct facts in 60 (median) | − and ÷ picks in 60 (median) |',
    '| ---: | ---: | ---: |',
    ...rows.map((r) => `| ${r.accuracy} | ${r.distinct} | ${r.subDiv} |`),
  ].join('\n');
}
