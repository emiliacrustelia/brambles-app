// Squared Paper background: a straight grid in `colors.gridLine` at `layout.gridSize`. Built once
// per size and rasterised, so timer frames never re-render it (PLAN §9.3). Child play and results
// screens only; parent screens are always plain.
import { memo, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme/useTheme';
import type { ScreenBackgroundProps } from '../types';

export function gridPath(width: number, height: number, size: number): string {
  if (size <= 0) return '';
  const parts: string[] = [];
  for (let x = size; x < width; x += size) parts.push(`M${x} 0V${height}`);
  for (let y = size; y < height; y += size) parts.push(`M0 ${y}H${width}`);
  return parts.join('');
}

const GridLayer = memo(function GridLayer({ width, height, size, color }: { width: number; height: number; size: number; color: string }) {
  const d = useMemo(() => gridPath(width, height, size), [width, height, size]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" renderToHardwareTextureAndroid shouldRasterizeIOS importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        <Path d={d} stroke={color} strokeWidth={1} fill="none" />
      </Svg>
    </View>
  );
});

export function Grid({ children }: ScreenBackgroundProps) {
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
