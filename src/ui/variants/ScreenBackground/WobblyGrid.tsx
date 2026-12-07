// Sunny Squares background: hand-drawn wobbly squared paper. The grid layer is built once per
// size and rasterised (no props change, timer frames never re-render it, PLAN §9.3).
import { memo, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme/useTheme';
import type { ScreenBackgroundProps } from '../types';

/** Deterministic wobble in [-1, 1]; no Math.random, so the paper looks the same every time. */
function wobble(i: number, k: number): number {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

export function wobblyGridPath(width: number, height: number, size: number, amplitude = 1.2): string {
  const parts: string[] = [];
  for (let i = 0, x = size; x < width; i++, x += size) {
    parts.push(`M${x} 0Q${x + amplitude * wobble(i, 1) * 2} ${height / 2} ${x + amplitude * wobble(i, 2)} ${height}`);
  }
  for (let j = 0, y = size; y < height; j++, y += size) {
    parts.push(`M0 ${y}Q${width / 2} ${y + amplitude * wobble(j, 3) * 2} ${width} ${y + amplitude * wobble(j, 4)}`);
  }
  return parts.join('');
}

const GridLayer = memo(function GridLayer({ width, height, size, color }: { width: number; height: number; size: number; color: string }) {
  const d = useMemo(() => wobblyGridPath(width, height, size), [width, height, size]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" renderToHardwareTextureAndroid shouldRasterizeIOS importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        <Path d={d} stroke={color} strokeWidth={1} fill="none" />
      </Svg>
    </View>
  );
});

export function WobblyGrid({ children }: ScreenBackgroundProps) {
  const { colors, layout } = useTheme();
  const { width, height } = useWindowDimensions();
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <GridLayer width={width} height={height} size={layout.gridSize} color={colors.gridLine} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
