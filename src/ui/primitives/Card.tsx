import { StyleSheet, View, type ViewProps } from 'react-native';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';

const factory = (t: Theme) =>
  StyleSheet.create({
    card: {
      backgroundColor: t.colors.surface,
      borderRadius: t.radii.card,
      borderWidth: t.borderWidths.hairline,
      borderColor: t.colors.border,
      padding: t.spacing.lg,
      gap: t.spacing.sm,
    },
  });

export function Card({ style, ...rest }: ViewProps) {
  const s = useThemedStyles(factory);
  return <View {...rest} style={[s.card, style]} />;
}
