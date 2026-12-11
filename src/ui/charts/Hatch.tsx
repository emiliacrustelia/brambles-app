// Shared SVG fill patterns for charts and heat maps (PLAN §6.8, §9.7, §10.1). Generic: colours come
// from the caller, which takes them from the theme. Place inside an <Svg><Defs>, then fill with
// `url(#id)`. Ids are scoped to one <Svg>.
import { Circle, Path, Pattern, Rect } from 'react-native-svg';

export interface PatternProps {
  id: string;
  color: string;
  /** Optional solid background drawn under the marks. */
  background?: string;
}

const CELL = 4;

/** Diagonal 45 degree lines, 1 px wide every 4 px (the theme's `pattern: 'hatch'`). */
export function HatchPattern({ id, color, background }: PatternProps) {
  return (
    <Pattern id={id} width={CELL} height={CELL} patternUnits="userSpaceOnUse">
      {background ? <Rect x={0} y={0} width={CELL} height={CELL} fill={background} /> : null}
      <Path d="M-1,1 L1,-1 M0,4 L4,0 M3,5 L5,3" stroke={color} strokeWidth={1} />
    </Pattern>
  );
}

/** Small dots every 4 px, for skipped segments. */
export function DotPattern({ id, color, background }: PatternProps) {
  return (
    <Pattern id={id} width={CELL} height={CELL} patternUnits="userSpaceOnUse">
      {background ? <Rect x={0} y={0} width={CELL} height={CELL} fill={background} /> : null}
      <Circle cx={2} cy={2} r={0.75} fill={color} />
    </Pattern>
  );
}
