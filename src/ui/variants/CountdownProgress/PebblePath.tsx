// Cairn CountdownProgress: one pebble per problem. Done = filled, current = heavier outline with a
// soft fill, to come = hollow outline: shape and fill, never colour alone. Screen readers get
// "Problem 8 of 20" and skip the drawing (PLAN §9.3).
import { View } from 'react-native';
import Svg, { Ellipse } from 'react-native-svg';
import { useTheme } from '@/theme/useTheme';
import type { CountdownProgressProps } from '../types';

// Drawing units of the viewBox (the SVG scales to the screen width), as in StarPath.
const CELL = 24;

export function PebblePath({ current, total, accessibilityLabel }: CountdownProgressProps) {
  const { colors, borderWidths } = useTheme();
  const perRow = Math.ceil(total / 2);
  const rows = total > perRow ? 2 : 1;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} accessibilityValue={{ min: 1, max: total, now: current }} testID="pebble-path">
      <Svg width="100%" viewBox={`0 0 ${perRow * CELL} ${rows * CELL}`} style={{ aspectRatio: perRow / rows }} importantForAccessibility="no-hide-descendants">
        {Array.from({ length: total }, (_, i) => {
          const done = i + 1 < current;
          const here = i + 1 === current;
          // Each stone is a slightly different size and tilt, deterministic so it never shifts.
          const rx = 9 + (i % 3) * 0.7;
          const ry = 7 + ((i + 1) % 3) * 0.6;
          const cx = (i % perRow) * CELL + CELL / 2;
          const cy = Math.floor(i / perRow) * CELL + CELL / 2;
          return (
            <Ellipse
              key={i}
              cx={cx}
              cy={cy}
              rx={rx}
              ry={ry}
              rotation={((i * 37) % 30) - 15}
              origin={`${cx}, ${cy}`}
              fill={done ? colors.progressFill : here ? colors.accentSoft : 'none'}
              stroke={colors.progressFill}
              strokeWidth={here ? borderWidths.focus + 1 : 1.5}
            />
          );
        })}
      </Svg>
    </View>
  );
}
