// Pure helpers for the results screen (PLAN §2.6, §8.2, §10.2). No React here.
import type { Game, Q1Row, Q3Row, Q4Row } from '@/db/types';
import { en } from '@/i18n/en';
import { OP_SYMBOL } from '@/ui/game/problemText';

export interface Counts {
  readonly right: number;
  readonly wrong: number;
  /** Skipped plus timed out. */
  readonly skipped: number;
  readonly ranOut: number;
  readonly total: number;
  /** Whole percent of answered problems that were right; null when nothing was answered. */
  readonly accuracyPct: number | null;
}

/** Counts from Q1. Accuracy = right / every attempt (right + wrong + skipped + ran out). */
export function countsFrom(rows: readonly Q1Row[]): Counts {
  const n = (o: Q1Row['outcome']) => rows.find((r) => r.outcome === o)?.n ?? 0;
  const right = n('right');
  const wrong = n('wrong');
  const ranOut = n('timed_out');
  const skipped = n('skipped') + ranOut;
  const total = right + wrong + skipped;
  return { right, wrong, skipped, ranOut, total, accuracyPct: total === 0 ? null : Math.round((right / total) * 100) };
}

/** The record badge text for a completed game (A13). Null when the state is unknown. */
export function recordText(game: Pick<Game, 'recordState' | 'prevBest'>): string | null {
  switch (game.recordState) {
    case 'new_record':
      return en.results.recordNew(game.prevBest ?? 0);
    case 'matched':
      return en.results.recordMatched;
    case 'first':
      return en.results.recordFirst;
    case 'none':
      return en.results.recordNone(game.prevBest ?? 0);
    default:
      return null;
  }
}

export function versusText(game: Pick<Game, 'score' | 'npcScore' | 'versusResult'>, opponent: string): string | null {
  if (game.versusResult === null || game.score === null || game.npcScore === null) return null;
  return en.results.versusLine(game.score, game.npcScore, opponent, game.versusResult);
}

export const factText = (r: Pick<Q3Row, 'op' | 'left_operand' | 'right_operand'>) =>
  `${r.left_operand} ${OP_SYMBOL[r.op]} ${r.right_operand}`;

export const slowTimeText = (r: Pick<Q3Row, 'outcome' | 'response_ms'>) =>
  r.outcome === 'timed_out' ? en.results.ranOutShort : en.results.seconds(r.response_ms);

export function outcomeIcon(outcome: Q3Row['outcome']): { icon: string; label: string } {
  switch (outcome) {
    case 'right':
      return { icon: '✓', label: en.results.outcomeRight };
    case 'wrong':
      return { icon: '✕', label: en.results.outcomeWrong };
    case 'skipped':
      return { icon: '↷', label: en.results.outcomeSkipped };
    case 'timed_out':
      return { icon: '↷', label: en.results.outcomeRanOut };
  }
}

/** "7 × 8 = 56 · you wrote 54", "12 − 5 = 7 · skipped", "8 + 7 = 15 · ran out". */
export function missText(r: Q4Row): string {
  const tail =
    r.outcome === 'wrong' && r.given_answer !== null
      ? en.results.youWrote(r.given_answer)
      : r.outcome === 'timed_out'
        ? en.results.ranOutShort
        : en.results.skippedShort;
  return `${factText(r)} = ${r.correct_answer} · ${tail}`;
}
