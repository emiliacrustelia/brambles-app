import { Pressable, StyleSheet } from 'react-native';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from './Text';

export interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Spoken label when the visible one is a symbol ("×" → "Multiply"). */
  accessibilityLabel?: string;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    chip: {
      minHeight: t.layout.minTapTarget,
      minWidth: t.layout.minTapTarget,
      paddingHorizontal: t.spacing.md,
      borderRadius: t.radii.pill,
      borderWidth: t.borderWidths.hairline,
      borderColor: t.colors.outline,
      backgroundColor: t.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // Selected is never colour alone: a check mark, a thicker outline and the selected state.
    selected: { borderWidth: t.borderWidths.outline, backgroundColor: t.colors.accentSoft },
  });

/** Toggleable chip for multi-select rows (operations, shapes). */
export function Chip({ label, selected, onPress, accessibilityLabel }: ChipProps) {
  const s = useThemedStyles(factory);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[s.chip, selected && s.selected]}
    >
      <Text variant="strong" maxFontSizeMultiplier={2}>
        {selected ? `✓ ${label}` : label}
      </Text>
    </Pressable>
  );
}
