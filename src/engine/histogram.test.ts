import { buildHistogram, histogramSpec, RAN_OUT_BIN, type HistogramRow } from './histogram';

describe('histogramSpec', () => {
  it('Sprint and Versus use 2 s bins with an open "10 s+" last bin', () => {
    for (const mode of ['sprint', 'versus'] as const) {
      expect(histogramSpec({ mode })).toEqual({ binMs: 2000, lastBin: 5, openEnded: true, limitMs: null, ranOutBin: false });
    }
  });
  it.each([
    [2, 1, 2],
    [5, 1, 5],
    [6, 1, 6],
    [7, 2, 4],
    [12, 2, 6],
    [13, 3, 5],
    [20, 4, 5],
  ])('Countdown %i s uses %i s bins (%i bins) and a ran-out bin', (limit, binSec, count) => {
    const s = histogramSpec({ mode: 'countdown', perProblemSec: limit });
    expect(s.binMs).toBe(binSec * 1000);
    expect(s.lastBin).toBe(count - 1);
    expect(s.limitMs).toBe(limit * 1000);
    expect(s.ranOutBin).toBe(true);
    expect(s.openEnded).toBe(false);
  });
});

describe('buildHistogram', () => {
  it('lists every bin, empty ones included, with the last Sprint bin open ended', () => {
    const bins = buildHistogram(histogramSpec({ mode: 'sprint' }), []);
    expect(bins.map((b) => b.bin)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(bins[0]).toMatchObject({ fromMs: 0, toMs: 2000, total: 0 });
    expect(bins[4]).toMatchObject({ fromMs: 8000, toMs: 10000 });
    expect(bins[5]).toMatchObject({ fromMs: 10000, toMs: null });
  });

  it('stacks outcomes per bin', () => {
    const rows: HistogramRow[] = [
      { bin: 0, outcome: 'right', n: 4 },
      { bin: 0, outcome: 'wrong', n: 1 },
      { bin: 2, outcome: 'skipped', n: 2 },
      { bin: 5, outcome: 'right', n: 1 },
    ];
    const bins = buildHistogram(histogramSpec({ mode: 'sprint' }), rows);
    expect(bins[0]).toMatchObject({ right: 4, wrong: 1, skipped: 0, total: 5 });
    expect(bins[2]).toMatchObject({ skipped: 2, total: 2 });
    expect(bins[5]).toMatchObject({ right: 1, total: 1 });
  });

  it('Countdown adds a separate ran-out bin, shown even when empty, and caps the last bin at L', () => {
    const spec = histogramSpec({ mode: 'countdown', perProblemSec: 10 });
    const bins = buildHistogram(spec, [{ bin: RAN_OUT_BIN, outcome: 'timed_out', n: 3 }]);
    expect(bins.map((b) => b.bin)).toEqual([0, 1, 2, 3, 4, RAN_OUT_BIN]);
    expect(bins[4]).toMatchObject({ fromMs: 8000, toMs: 10000 });
    expect(bins[5]).toMatchObject({ skipped: 3, total: 3, fromMs: null, toMs: null });
    expect(buildHistogram(spec, []).at(-1)).toMatchObject({ bin: RAN_OUT_BIN, total: 0 });
  });

  it('appends a ran-out bin in Sprint only when a row needs it', () => {
    const spec = histogramSpec({ mode: 'sprint' });
    expect(buildHistogram(spec, []).some((b) => b.bin === RAN_OUT_BIN)).toBe(false);
    expect(buildHistogram(spec, [{ bin: RAN_OUT_BIN, outcome: 'timed_out', n: 1 }]).at(-1)?.total).toBe(1);
  });
});
