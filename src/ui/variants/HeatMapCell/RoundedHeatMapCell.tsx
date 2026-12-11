// Sunny Squares heat-map cell, 'rounded' shape (PLAN §9.5, §6.8). Known: solid heatStop fill.
// Often wrong: white fill, 45 degree hatch and a solid outline. Not tried: dashed outline, no fill.
// Selected: a ring drawn outside the cell (shape cue, never colour alone) plus
// accessibilityState.selected. Memoised: 169 of these render per map.
import { memo } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Defs, Rect } from 'react-native-svg';
import { heatStop, type HeatCellStyle } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { HatchPattern } from '@/ui/charts/Hatch';
import type { HeatMapCellProps } from '../types';

function RoundedHeatMapCellBase({ status, op, row, col, size, selected = false, onPress, accessibilityLabel }: HeatMapCellProps) {
  const theme = useTheme();
  const { heat } = theme.colors;
  const radius = theme.radii.heatCell;
  const ring = theme.borderWidths.focus + 1;
  const kind = status.kind;

  let fill: HeatCellStyle['fill'] = 'transparent';
  let border = heat.unseen;
  let hatch = false;
  if (kind === 'known') {
    fill = heatStop(theme, status.level);
    border = { ...heat.unseen, fill, borderColor: 'transparent', borderWidth: 0, borderStyle: 'solid' };
  } else if (kind === 'unreliable') {
    fill = heat.unreliable.fill;
    border = heat.unreliable;
    hatch = heat.unreliable.pattern === 'hatch';
  } else if (kind === 'na') {
    fill = theme.colors.surface;
    border = { ...heat.unseen, borderColor: 'transparent', borderWidth: 0 };
  } else {
    fill = heat.unseen.fill;
  }

  const box = (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: fill,
        borderColor: border.borderColor,
        borderWidth: border.borderWidth,
        borderStyle: border.borderStyle,
        overflow: 'hidden',
      }}
    >
      {hatch ? (
        <Svg width={size} height={size} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Defs>
            <HatchPattern id={`hatch-${op}-${row}-${col}`} color={heat.unreliable.patternColor ?? theme.colors.border} />
          </Defs>
          <Rect x={0} y={0} width={size} height={size} fill={`url(#hatch-${op}-${row}-${col})`} />
        </Svg>
      ) : null}
    </View>
  );

  const ringed = (
    <View
      style={{
        padding: ring,
        margin: -ring,
        borderRadius: radius + ring,
        borderWidth: selected ? ring : 0,
        borderColor: heat.selectedRing,
      }}
    >
      {box}
    </View>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel} accessibilityState={{ selected }}>
        {ringed}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={onPress}
    >
      {ringed}
    </Pressable>
  );
}

export const RoundedHeatMapCell = memo(RoundedHeatMapCellBase);
