// How each outcome is drawn in charts (PLAN §9.7, §10.1): never colour alone. Right is a solid
// fill, wrong is hatched, skipped (and ran out) is the soft skip tint with a 1 px status.skip
// outline and a dot pattern.
import type { Theme } from '@/theme/themes';

export type ChartOutcome = 'right' | 'wrong' | 'skipped' | 'ranOut';

export interface OutcomeFill {
  fill: string;
  stroke: string;
  strokeWidth: number;
  pattern: 'none' | 'hatch' | 'dots';
  patternColor: string;
}

const OUTLINE_PX = 1;

export function outcomeFill(t: Theme, outcome: ChartOutcome): OutcomeFill {
  const s = t.colors.status;
  switch (outcome) {
    case 'right':
      return { fill: s.correct, stroke: s.correct, strokeWidth: OUTLINE_PX, pattern: 'none', patternColor: t.colors.surface };
    case 'wrong':
      return { fill: s.wrong, stroke: s.wrong, strokeWidth: OUTLINE_PX, pattern: 'hatch', patternColor: t.colors.surface };
    default:
      return { fill: s.skipSoft, stroke: s.skip, strokeWidth: OUTLINE_PX, pattern: 'dots', patternColor: s.skip };
  }
}

/** Pattern id for an outcome, unique within one <Svg>. */
export const patternId = (outcome: ChartOutcome) => `pat-${outcome}`;
