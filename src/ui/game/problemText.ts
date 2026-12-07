// Problem display and speech (PLAN §3.3). Symbols + − × ÷; screen readers hear words.
import type { Op } from '@/engine/game/types';

export const OP_SYMBOL: Record<Op, string> = { add: '+', sub: '−', mul: '×', div: '÷' };
const OP_WORD: Record<Op, string> = { add: 'plus', sub: 'minus', mul: 'times', div: 'divided by' };

/** "56 ÷ 8 =" */
export function displayProblem(op: Op, left: number, right: number): string {
  return `${left} ${OP_SYMBOL[op]} ${right} =`;
}

/** "56 divided by 8" */
export function spokenProblem(op: Op, left: number, right: number): string {
  return `${left} ${OP_WORD[op]} ${right}`;
}

/** Score with a true minus sign: "−2" (PLAN §2.1). */
export function formatScore(score: number): string {
  return score < 0 ? `−${-score}` : String(score);
}
