// CI smoke budget (PLAN §14.3 performance, §4.8): building the adaptive state from a full snapshot
// (baselines, 663 per-fact stats) and the fact-map model for all four operations. These are
// generous guards against an accidental quadratic loop on a CI machine, not device numbers: the
// device budgets (fact map under 300 ms on the low-end Android) need real hardware.
import { OPS_ORDER } from '../facts';
import { buildFactMap } from '../familiarity';
import type { GameConfig } from '../game/types';
import { seedStream } from '../rng';
import { adaptiveSelector, type AdaptiveState } from './selector';
import { buildBaselines } from './factStats';
import { practised, snapshotOf } from '../../../test/engine/adaptiveFixtures';
import type { Q8Row } from '@/db/types';
import { cellDetail } from '@/features/factMaps/factMapModel';

const CONFIG: GameConfig = { mode: 'sprint', durationSec: 600, focus: 'gentle', ops: ['add', 'sub', 'mul', 'div'] };

describe('CI smoke budgets (not device numbers)', () => {
  it('the adaptive snapshot build for every fact of every operation takes under 1 s', () => {
    const snapshot = snapshotOf({
      add: practised('add', 5),
      sub: practised('sub', 5),
      mul: practised('mul', 5),
      div: practised('div', 5),
    });
    const t0 = performance.now();
    buildBaselines(snapshot, CONFIG.ops);
    const init = adaptiveSelector.init({ config: CONFIG, stats: snapshot, rng: seedStream(5, 'child') });
    const s: AdaptiveState = init.state;
    const ms = performance.now() - t0;
    expect(s.stats).toHaveLength(663);
    expect(ms).toBeLessThan(1000);
  });

  it('the fact-map model build (four maps and every cell detail) takes under 500 ms', () => {
    const rows: Q8Row[] = [];
    for (let row = 0; row <= 12; row++) {
      for (let col = 0; col <= 12; col++) rows.push({ fact_row: row, fact_col: col, n: 12, n_right: 10, median_ms: 1000 + row * 100 + col * 30 });
    }
    const t0 = performance.now();
    const maps = OPS_ORDER.map((op) => buildFactMap(op, rows));
    for (const cells of maps) for (const cell of cells) if (!(cell.op === 'div' && cell.row === 0)) cellDetail(cell, []);
    const ms = performance.now() - t0;
    expect(maps.every((m) => m.length === 169)).toBe(true);
    expect(ms).toBeLessThan(500);
  });
});
