// Time-per-problem histogram bin rules (PLAN §7.3 Q2, §8.2). Pure: no strings, no React.
// Sprint and Versus: 2 s bins with a last bin "10 s+". Countdown: bins of ceil(L/6) s over the
// per-problem limit L, plus a separate "ran out" bin (Q2 bin -1).
import type { GameConfig } from './game/types';

export const RAN_OUT_BIN = -1;

export interface HistogramSpec {
  /** Bin width in ms (the Q2 `binMs` argument). */
  readonly binMs: number;
  /** Index of the last regular bin (the Q2 `lastBin` argument). */
  readonly lastBin: number;
  /** True when the last bin is open ended ("10 s+"). */
  readonly openEnded: boolean;
  /** Upper limit in ms of the last bin when it is closed (Countdown's L); null when open ended. */
  readonly limitMs: number | null;
  /** Whether a separate "ran out" bin is shown even when empty. */
  readonly ranOutBin: boolean;
}

export interface HistogramBin {
  /** Bin index, or RAN_OUT_BIN. */
  readonly bin: number;
  /** Inclusive lower bound in ms; null for the ran-out bin. */
  readonly fromMs: number | null;
  /** Exclusive upper bound in ms; null for the open-ended last bin and the ran-out bin. */
  readonly toMs: number | null;
  readonly right: number;
  readonly wrong: number;
  readonly skipped: number;
  readonly total: number;
}

export interface HistogramRow {
  readonly bin: number;
  readonly outcome: 'right' | 'wrong' | 'skipped' | 'timed_out';
  readonly n: number;
}

const SPRINT_BIN_MS = 2000;
const SPRINT_LAST_BIN = 5;
const COUNTDOWN_BINS = 6;

export function histogramSpec(config: Pick<GameConfig, 'mode'> & { perProblemSec?: number }): HistogramSpec {
  if (config.mode === 'countdown') {
    const limitSec = Math.max(1, config.perProblemSec ?? 5);
    const binSec = Math.ceil(limitSec / COUNTDOWN_BINS);
    const count = Math.ceil(limitSec / binSec);
    return { binMs: binSec * 1000, lastBin: count - 1, openEnded: false, limitMs: limitSec * 1000, ranOutBin: true };
  }
  return { binMs: SPRINT_BIN_MS, lastBin: SPRINT_LAST_BIN, openEnded: true, limitMs: null, ranOutBin: false };
}

/** Every regular bin in order (empty ones included), then the ran-out bin when it applies. */
export function buildHistogram(spec: HistogramSpec, rows: readonly HistogramRow[]): HistogramBin[] {
  const bins: HistogramBin[] = [];
  const tally = (bin: number) => {
    let right = 0;
    let wrong = 0;
    let skipped = 0;
    for (const r of rows) {
      if (r.bin !== bin) continue;
      if (r.outcome === 'right') right += r.n;
      else if (r.outcome === 'wrong') wrong += r.n;
      else skipped += r.n;
    }
    return { right, wrong, skipped, total: right + wrong + skipped };
  };
  for (let i = 0; i <= spec.lastBin; i++) {
    const last = i === spec.lastBin;
    const from = i * spec.binMs;
    const to = last ? (spec.openEnded ? null : (spec.limitMs ?? (i + 1) * spec.binMs)) : (i + 1) * spec.binMs;
    bins.push({ bin: i, fromMs: from, toMs: to, ...tally(i) });
  }
  const ran = tally(RAN_OUT_BIN);
  if (spec.ranOutBin || ran.total > 0) bins.push({ bin: RAN_OUT_BIN, fromMs: null, toMs: null, ...ran });
  return bins;
}
