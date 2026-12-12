// Spoken text for screen readers (PLAN §3.3, §10.1): problems in words, never symbols.
import type { Op } from '@/engine/game/types';

const OP_WORD: Record<Op, string> = { add: 'plus', sub: 'minus', mul: 'times', div: 'divided by' };

/** "56 divided by 8", "7 times 8", "21 minus 9", "12 plus 9". */
export function spokenProblem(op: Op, left: number, right: number): string {
  return `${left} ${OP_WORD[op]} ${right}`;
}
