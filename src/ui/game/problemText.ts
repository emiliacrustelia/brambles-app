// Problem display and speech (PLAN §3.3). Symbols + − × ÷; screen readers hear words.
import { spokenProblem } from '@/a11y/speech';
import type { Op } from '@/engine/game/types';

export const OP_SYMBOL: Record<Op, string> = { add: '+', sub: '−', mul: '×', div: '÷' };

/** "56 divided by 8" (lives in src/a11y/speech.ts). */
export { spokenProblem };

/** "56 ÷ 8 =" */
export function displayProblem(op: Op, left: number, right: number): string {
  return `${left} ${OP_SYMBOL[op]} ${right} =`;
}

/** Score with a true minus sign: "−2" (PLAN §2.1). */
export function formatScore(score: number): string {
  return score < 0 ? `−${-score}` : String(score);
}
