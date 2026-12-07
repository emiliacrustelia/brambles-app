// Sunny Squares OpponentBadge: a small robot head and the opponent's name. The leader chevron
// belongs to the Scoreboard, which knows who is ahead.
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import type { Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from '@/ui/primitives/Text';
import type { OpponentBadgeProps } from '../types';

const factory = (t: Theme) => StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs } });

export function RobotBadge({ context }: OpponentBadgeProps) {
  const theme = useTheme();
  const s = useThemedStyles(factory);
  const size = context === 'results' ? 40 : 24;
  const { colors } = theme;
  return (
    <View style={s.row} accessible accessibilityLabel={theme.variants.opponent.name} testID="opponent-badge">
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Line x1={12} y1={2} x2={12} y2={6} stroke={colors.outline} strokeWidth={1.5} />
        <Circle cx={12} cy={2.5} r={1.5} fill={colors.accent} stroke={colors.outline} strokeWidth={1} />
        <Rect x={3} y={6} width={18} height={15} rx={4} fill={colors.accentSoft} stroke={colors.outline} strokeWidth={1.5} />
        <Circle cx={9} cy={13} r={1.8} fill={colors.outline} />
        <Circle cx={15} cy={13} r={1.8} fill={colors.outline} />
        <Line x1={9} y1={18} x2={15} y2={18} stroke={colors.outline} strokeWidth={1.5} strokeLinecap="round" />
      </Svg>
      <Text variant={context === 'results' ? 'strong' : 'label'} maxFontSizeMultiplier={1.3}>
        {theme.variants.opponent.name}
      </Text>
    </View>
  );
}
