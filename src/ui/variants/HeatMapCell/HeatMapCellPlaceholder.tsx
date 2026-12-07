// Placeholder until /inc2-02-fact-maps builds the real cells (§9.5). Draws a labelled box.
import { Pressable, View } from 'react-native';
import { heatStop } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import type { HeatMapCellProps } from '../types';

export function HeatMapCellPlaceholder({ size, onPress, accessibilityLabel }: HeatMapCellProps) {
  const theme = useTheme();
  const box = (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: theme.radii.heatCell,
        backgroundColor: heatStop(theme, 3),
        borderWidth: theme.borderWidths.hairline,
        borderColor: theme.colors.border,
      }}
    />
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel}>
        {box}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress}>
      {box}
    </Pressable>
  );
}
