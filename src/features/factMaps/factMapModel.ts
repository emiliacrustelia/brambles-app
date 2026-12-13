// Loading and cell-detail model for the fact maps (PLAN §3.4, §7.3 Q8 and Q9).
import { OPS_ORDER } from '@/engine/facts';
import { MIN_ATTEMPTS, buildFactMap, type MapCell } from '@/engine/familiarity';
import type { Op, Outcome } from '@/engine/game/types';
import type { Q9Row, QueriesRepo } from '@/db/types';
import { en } from '@/i18n/en';
import { seconds, statusWord, writtenFact } from '@/ui/charts/heatMapText';

const f = en.factMap;

export interface OpData {
  readonly cells: MapCell[];
  /** Q9 rows, oldest first (by insertion id). */
  readonly attempts: readonly Q9Row[];
}
export type FactMapData = Readonly<Record<Op, OpData>>;

export async function loadFactMaps(q: Pick<QueriesRepo, 'familiarity' | 'factRows'>, profileId: number): Promise<FactMapData> {
  const entries = await Promise.all(
    OPS_ORDER.map(async (op) => {
      const [rows, attempts] = await Promise.all([q.familiarity(profileId, op), q.factRows(profileId, op)]);
      return [op, { cells: buildFactMap(op, rows), attempts: [...attempts].sort((a, b) => a.id - b.id) }] as const;
    }),
  );
  return Object.fromEntries(entries) as unknown as FactMapData;
}

export interface CellDetail {
  title: string;
  status: string;
  rightOf: string;
  usually: string | null;
  strip: { icon: string; word: string }[];
}

/** What the sheet shows for one cell (§3.4). `attempts` may hold other cells' rows. */
export function cellDetail(cell: MapCell, attempts: readonly Q9Row[]): CellDetail {
  const mine = attempts.filter((a) => a.fact_row === cell.row && a.fact_col === cell.col);
  const word = statusWord(cell.status);
  return {
    title: writtenFact(cell),
    status: cell.status.kind === 'known' ? `${word}, ${f.statusKnown(cell.status.level).toLowerCase()}` : word,
    rightOf:
      cell.n === 0
        ? f.noTries
        : cell.n < MIN_ATTEMPTS
          ? f.rightSoFar(cell.nRight, cell.n, MIN_ATTEMPTS - cell.n)
          : f.rightOf(cell.nRight, cell.n),
    usually: cell.status.kind === 'known' ? f.usually(seconds(cell.status.medianMs)) : null,
    strip: mine.map((a) => ({ icon: f.outcomeIcons[a.outcome as Outcome], word: f.outcomes[a.outcome as Outcome] })),
  };
}

/** Facts the map counts as tried: at least 3 tries, so shaded or often wrong (S19). */
export function triedCount(cells: readonly MapCell[]): number {
  return cells.filter((c) => c.status.kind === 'known' || c.status.kind === 'unreliable').length;
}
