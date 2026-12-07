// Sunny Squares CountdownProgress: one star per problem, filled as you go. Done = filled star,
// current = outlined star with a heavier stroke, to come = faint outline: shape and fill, never
// colour alone. Screen readers get "Problem 8 of 20" and skip the drawing (PLAN §9.3).
import { View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { useTheme } from '@/theme/useTheme';
import type { CountdownProgressProps } from '../types';

const CELL = 24;

function starPoints(cx: number, cy: number, outer: number, inner: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

export function StarPath({ current, total, accessibilityLabel }: CountdownProgressProps) {
  const { colors, borderWidths } = useTheme();
  const perRow = Math.ceil(total / 2);
  const rows = total > perRow ? 2 : 1;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} accessibilityValue={{ min: 1, max: total, now: current }} testID="star-path">
      <Svg width="100%" viewBox={`0 0 ${perRow * CELL} ${rows * CELL}`} style={{ aspectRatio: perRow / rows }} importantForAccessibility="no-hide-descendants">
        {Array.from({ length: total }, (_, i) => {
          const done = i + 1 < current;
          const here = i + 1 === current;
          return (
            <Polygon
              key={i}
              points={starPoints((i % perRow) * CELL + CELL / 2, Math.floor(i / perRow) * CELL + CELL / 2, 10, 4.6)}
              fill={done ? colors.progressFill : here ? colors.accentSoft : 'none'}
              stroke={here ? colors.outline : colors.progressFill}
              strokeWidth={here ? borderWidths.outline * 0.6 : 1}
              strokeLinejoin="round"
            />
          );
        })}
      </Svg>
    </View>
  );
}
