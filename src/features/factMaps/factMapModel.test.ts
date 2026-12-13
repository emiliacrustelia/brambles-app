// Fact-map wording (PLAN S19, §3.4): the summary and the detail sheet follow the same 3-try rule as
// the cells. Found in the v0.3 designer screenshots: "1 facts tried" counted facts the map still
// showed as "Not tried yet", and a 2-try fact said "Right 2 of the last 2 tries".
import { buildFactMap, type FamiliarityRow } from '@/engine/familiarity';
import { en } from '@/i18n/en';
import { cellDetail, triedCount } from './factMapModel';

const row = (fact_row: number, fact_col: number, n: number, n_right: number, median_ms: number | null): FamiliarityRow => ({
  fact_row,
  fact_col,
  n,
  n_right,
  median_ms,
});

const cellAt = (rows: FamiliarityRow[], r: number, c: number) => {
  const cell = buildFactMap('mul', rows).find((x) => x.row === r && x.col === c);
  if (!cell) throw new Error('no cell');
  return cell;
};

describe('fact-map wording', () => {
  it('counts only facts with at least 3 tries as tried', () => {
    const cells = buildFactMap('mul', [row(1, 1, 1, 1, 900), row(1, 2, 2, 2, 900), row(3, 3, 3, 3, 1500), row(4, 4, 3, 1, 1500)]);
    expect(triedCount(cells)).toBe(2);
  });

  it('says "1 fact" for one and "facts" otherwise', () => {
    expect(en.factMap.mapSummary('Addition', 1, 0)).toBe('Addition fact map. 1 fact tried, 0 often wrong.');
    expect(en.factMap.mapSummary('Addition', 0, 0)).toBe('Addition fact map. 0 facts tried, 0 often wrong.');
    expect(en.factMap.mapSummary('Addition', 12, 2)).toBe('Addition fact map. 12 facts tried, 2 often wrong.');
  });

  it.each([
    [0, 0, 'No tries yet'],
    [1, 1, 'Right 1 of 1 try so far. Needs 2 more tries to show on the map.'],
    [2, 1, 'Right 1 of 2 tries so far. Needs 1 more try to show on the map.'],
    [3, 2, 'Right 2 of the last 3 tries'],
    [10, 10, 'Right 10 of the last 10 tries'],
  ])('n = %i, right %i: "%s"', (n, nRight, text) => {
    const rows = n === 0 ? [] : [row(6, 7, n, nRight, nRight > 0 ? 2000 : null)];
    const detail = cellDetail(cellAt(rows, 6, 7), []);
    expect(detail.rightOf).toBe(text);
    if (n < 3) expect(detail.status).toBe('Not tried yet');
  });
});
