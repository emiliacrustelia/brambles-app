// Words for fact-map cells (PLAN §3.4, §6.8, §10.1): status in words, spoken fact, seconds.
import type { MapCell } from '@/engine/familiarity';
import { makeFact } from '@/engine/facts';
import type { CellStatus } from '@/engine/game/types';
import { en } from '@/i18n/en';
import { OP_SYMBOL, displayProblem, spokenProblem } from '@/ui/game/problemText';

const f = en.factMap;

export const seconds = (ms: number): string => (ms / 1000).toFixed(1);

/** A cell's status as a word ("Quick", "Often wrong", "Not tried yet"). */
export function statusWord(status: CellStatus): string {
  switch (status.kind) {
    case 'known':
      return f.levelWords[status.level - 1];
    case 'unreliable':
      return f.statusOften;
    default:
      return f.statusNotTried;
  }
}

export function spokenFact(cell: Pick<MapCell, 'op' | 'row' | 'col'>): string {
  const fact = makeFact(cell.op, cell.row, cell.col);
  return spokenProblem(fact.op, fact.left, fact.right);
}

/** "7 × 8 = 56" */
export function writtenFact(cell: Pick<MapCell, 'op' | 'row' | 'col'>): string {
  const fact = makeFact(cell.op, cell.row, cell.col);
  return `${displayProblem(fact.op, fact.left, fact.right)} ${fact.answer}`;
}

/** "7 times 8, Quick, usually 2.4 s" (the seconds only when the cell is shaded). */
export function cellLabel(cell: MapCell): string {
  const status = statusWord(cell.status);
  return cell.status.kind === 'known'
    ? f.cellLabelUsually(spokenFact(cell), status, seconds(cell.status.medianMs))
    : f.cellLabel(spokenFact(cell), status);
}

export { OP_SYMBOL };
