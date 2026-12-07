// Sunny Squares decorations: paper tape, a star and a cloud, small and static, in the corners of
// results and picker screens. Never on the play area (PLAN §9.3). Hidden from screen readers.
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Polygon, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/useTheme';
import type { DecorationsProps } from '../types';

export function Doodles({ style }: DecorationsProps) {
  const { colors, borderWidths, layout } = useTheme();
  return (
    <View pointerEvents="none" style={[styles.box, style]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden testID="doodles">
      <Svg width={120} height={48} viewBox="0 0 120 48">
        <Rect x={4} y={14} width={30} height={14} fill={colors.highlight} stroke={colors.outline} strokeWidth={1} transform={`rotate(${layout.badgeTiltDeg * -3} 19 21)`} />
        <Polygon points="60,6 64,17 76,17 66,24 70,36 60,29 50,36 54,24 44,17 56,17" fill={colors.accentSoft} stroke={colors.outline} strokeWidth={borderWidths.hairline} />
        <Path
          d="M88 38a8 8 0 0 1 2-15 10 10 0 0 1 19 3 6 6 0 0 1-1 12z"
          fill={colors.surface}
          stroke={colors.outline}
          strokeWidth={borderWidths.hairline}
          transform={`rotate(${layout.badgeTiltDeg} 100 30)`}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignSelf: 'flex-start' } });
