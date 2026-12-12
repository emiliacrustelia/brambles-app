// Heat-map cells for Squared Paper (square), Cairn (pebble) and Lantern Hour (circle), PLAN §9.5.
// Known: solid heatStop fill. Often wrong: white fill, 45 degree hatch and an outline. Not tried:
// the theme's own look (dashed outline, inset hollow or thin outline). Selected: a ring outside the
// cell (shape cue, never colour alone) plus accessibilityState.selected. Memoised: 169 per map.
import { memo } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import Svg, { Defs, Rect } from 'react-native-svg';
import { heatStop, type HeatCellStyle } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { HatchPattern } from '@/ui/charts/Hatch';
import { boxShadowSupported, shadowStyle } from '@/ui/primitives/shadow';
import type { HeatMapCellProps } from '../types';

type Shape = 'square' | 'pebble' | 'circle';

/** Corner radii: square uses the theme's cell radius, circle is half the edge, pebble varies per cell. */
export function cellCorners(shape: Shape, size: number, base: number, row: number, col: number): ViewStyle {
  if (shape === 'square') return { borderRadius: base };
  if (shape === 'circle') return { borderRadius: size / 2 };
  const set = [0.34, 0.28, 0.32, 0.26];
  const k = (row + col) % 4;
  const r = (i: number) => size * set[(i + k) % 4]!;
  return { borderTopLeftRadius: r(0), borderTopRightRadius: r(1), borderBottomRightRadius: r(2), borderBottomLeftRadius: r(3) };
}

function ShapedBase({ shape, status, op, row, col, size, selected = false, onPress, accessibilityLabel }: HeatMapCellProps & { shape: Shape }) {
  const theme = useTheme();
  const { heat } = theme.colors;
  const ring = theme.borderWidths.focus + 1;
  const kind = status.kind;

  let fill: HeatCellStyle['fill'] = 'transparent';
  let border: HeatCellStyle = heat.unseen;
  let hatch = false;
  if (kind === 'known') {
    fill = heatStop(theme, status.level);
    border = { ...heat.unseen, fill, borderColor: 'transparent', borderWidth: 0, borderStyle: 'solid', inset: false };
  } else if (kind === 'unreliable') {
    fill = heat.unreliable.fill;
    border = heat.unreliable;
    hatch = heat.unreliable.pattern === 'hatch';
  } else if (kind === 'na') {
    fill = theme.colors.surface;
    border = { ...heat.unseen, borderColor: 'transparent', borderWidth: 0, inset: false };
  } else {
    fill = heat.unseen.fill;
  }

  const supported = boxShadowSupported();
  // An inset hollow is an inset shadow; where that fails, a hairline border keeps it visible.
  const hollow: ViewStyle | null =
    border.inset && kind !== 'known'
      ? supported
        ? shadowStyle(theme.shadows.sunken, true)
        : { borderWidth: theme.borderWidths.hairline, borderColor: theme.colors.border }
      : null;
  const corners = cellCorners(shape, size, theme.radii.heatCell, row, col);
  const outer: ViewStyle =
    shape === 'circle' ? { borderRadius: size / 2 + ring } : shape === 'square' ? { borderRadius: theme.radii.heatCell + ring } : { borderRadius: size * 0.34 + ring };

  const box = (
    <View
      style={[
        { width: size, height: size, backgroundColor: fill, borderColor: border.borderColor, borderWidth: border.borderWidth, borderStyle: border.borderStyle, overflow: 'hidden' },
        corners,
        hollow,
      ]}
    >
      {hatch ? (
        <Svg width={size} height={size} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Defs>
            <HatchPattern id={`hatch-${shape}-${op}-${row}-${col}`} color={heat.unreliable.patternColor ?? theme.colors.border} />
          </Defs>
          <Rect x={0} y={0} width={size} height={size} fill={`url(#hatch-${shape}-${op}-${row}-${col})`} />
        </Svg>
      ) : null}
    </View>
  );

  const ringed = (
    <View style={[{ padding: ring, margin: -ring, borderWidth: selected ? ring : 0, borderColor: heat.selectedRing }, outer]}>{box}</View>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel} accessibilityState={{ selected }}>
        {ringed}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ selected }} onPress={onPress}>
      {ringed}
    </Pressable>
  );
}

const Memo = memo(ShapedBase);

export const SquareHeatMapCell = memo((props: HeatMapCellProps) => <Memo shape="square" {...props} />);
export const PebbleHeatMapCell = memo((props: HeatMapCellProps) => <Memo shape="pebble" {...props} />);
export const CircleHeatMapCell = memo((props: HeatMapCellProps) => <Memo shape="circle" {...props} />);
SquareHeatMapCell.displayName = 'SquareHeatMapCell';
PebbleHeatMapCell.displayName = 'PebbleHeatMapCell';
CircleHeatMapCell.displayName = 'CircleHeatMapCell';
