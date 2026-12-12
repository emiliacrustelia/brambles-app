// Lantern Hour OpponentBadge: a small owl and the opponent's name ("Owl", decision Q15). The
// leader chevron belongs to the Scoreboard, which knows who is ahead.
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import type { Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from '@/ui/primitives/Text';
import type { OpponentBadgeProps } from '../types';

const factory = (t: Theme) => StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs } });

export function OwlBadge({ context }: OpponentBadgeProps) {
  const theme = useTheme();
  const s = useThemedStyles(factory);
  const size = context === 'results' ? theme.layout.minTapTarget - theme.spacing.sm : theme.spacing.xl;
  const { colors } = theme;
  return (
    <View style={s.row} accessible accessibilityLabel={theme.variants.opponent.name} testID="opponent-badge">
      <Svg width={size} height={size} viewBox="0 0 24 24" importantForAccessibility="no-hide-descendants">
        <Path d="M5 9 L5 3.5 L9.5 6.5 Z M19 9 L19 3.5 L14.5 6.5 Z" fill={colors.surface} stroke={colors.accent} strokeWidth={1.2} strokeLinejoin="round" />
        <Ellipse cx={12} cy={14} rx={8} ry={8.5} fill={colors.surface} stroke={colors.accent} strokeWidth={1.5} />
        <Circle cx={8.7} cy={12} r={3} fill={colors.background} stroke={colors.accent} strokeWidth={1.2} />
        <Circle cx={15.3} cy={12} r={3} fill={colors.background} stroke={colors.accent} strokeWidth={1.2} />
        <Circle cx={8.7} cy={12} r={1.2} fill={colors.accent} />
        <Circle cx={15.3} cy={12} r={1.2} fill={colors.accent} />
        <Path d="M12 14.5 L10.8 16.8 L13.2 16.8 Z" fill={colors.accent} />
      </Svg>
      <Text variant={context === 'results' ? 'strong' : 'label'} maxFontSizeMultiplier={1.3}>
        {theme.variants.opponent.name}
      </Text>
    </View>
  );
}
