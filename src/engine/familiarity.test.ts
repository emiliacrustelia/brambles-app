import { buildFactMap, classifyCell, isEmptyMap, listOrder } from './familiarity';

// 3 x 3 = 9: one-digit answer (bands 2/3/5/8 s). 7 x 8 = 56: two-digit answer (3/4.5/7.5/12 s).
describe('classifyCell (§7.4, §14.2)', () => {
  it.each([0, 2])('n = %i is not tried', (n) => {
    expect(classifyCell('mul', 3, 3, n, n, n === 0 ? null : 1000)).toEqual({ kind: 'notTried', n });
  });
  it('n = 3 with 1 miss is unreliable', () => {
    expect(classifyCell('mul', 3, 3, 3, 2, null)).toEqual({ kind: 'unreliable', n: 3, misses: 1 });
  });
  it('n = 4 with 1 miss is unreliable, n = 5 with 1 miss is known', () => {
    expect(classifyCell('mul', 3, 3, 4, 3, 1500).kind).toBe('unreliable');
    expect(classifyCell('mul', 3, 3, 5, 4, 1500)).toEqual({ kind: 'known', level: 5, medianMs: 1500, n: 5 });
  });
  it('n = 10: 2 misses known, 3 misses unreliable', () => {
    expect(classifyCell('mul', 3, 3, 10, 8, 1500).kind).toBe('known');
    expect(classifyCell('mul', 3, 3, 10, 7, 1500)).toEqual({ kind: 'unreliable', n: 10, misses: 3 });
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
  ])('one-digit answer: %i ms is level %i', (ms, level) => {
    expect(classifyCell('mul', 3, 3, 5, 5, ms)).toMatchObject({ kind: 'known', level });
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
  ])('two-digit answer: %i ms is level %i', (ms, level) => {
    expect(classifyCell('mul', 7, 8, 5, 5, ms)).toMatchObject({ kind: 'known', level });
  });
  it('subtraction and addition use the answer, not the operands', () => {
    expect(classifyCell('add', 5, 5, 5, 5, 2500)).toMatchObject({ level: 5 }); // 10: two digits
    expect(classifyCell('sub', 12, 9, 5, 5, 2500)).toMatchObject({ level: 4 }); // answer 9
  });
  it('÷ row 0 is n/a whatever the data', () => {
    expect(classifyCell('div', 0, 4, 10, 10, 500)).toEqual({ kind: 'na' });
    expect(classifyCell('div', 0, 4, 0, 0, null)).toEqual({ kind: 'na' });
  });
});

describe('buildFactMap and listOrder', () => {
  const rows = [
    { fact_row: 7, fact_col: 8, n: 5, n_right: 5, median_ms: 6000 }, // known, level 3 ... 56 -> 2-digit: 6000 < 7500 so level 3
    { fact_row: 2, fact_col: 2, n: 5, n_right: 5, median_ms: 9000 }, // known, level 1
    { fact_row: 3, fact_col: 3, n: 4, n_right: 3, median_ms: 900 }, // unreliable 25%
    { fact_row: 4, fact_col: 4, n: 4, n_right: 2, median_ms: 900 }, // unreliable 50%
    { fact_row: 5, fact_col: 5, n: 2, n_right: 2, median_ms: 900 }, // not tried, some data
  ];
  it('has 169 cells, 156 valid for ÷, and empty detection', () => {
    expect(buildFactMap('mul', rows)).toHaveLength(169);
    expect(buildFactMap('div', []).filter((c) => c.status.kind === 'na')).toHaveLength(13);
    expect(isEmptyMap(buildFactMap('mul', []))).toBe(true);
    expect(isEmptyMap(buildFactMap('mul', rows))).toBe(false);
  });
  it('lists often wrong first, then slowest, then not tried', () => {
    const list = listOrder(buildFactMap('mul', rows));
    expect(list).toHaveLength(169);
    expect(list.slice(0, 2).map((c) => [c.row, c.col])).toEqual([
      [4, 4],
      [3, 3],
    ]);
    expect(list.slice(2, 4).map((c) => [c.row, c.col])).toEqual([
      [2, 2],
      [7, 8],
    ]);
    expect(list[4]).toMatchObject({ row: 5, col: 5 });
    expect(list.slice(5).every((c) => c.status.kind === 'notTried')).toBe(true);
  });
  it('omits ÷ row 0', () => {
    expect(listOrder(buildFactMap('div', []))).toHaveLength(156);
  });
});
