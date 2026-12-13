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
      flexDirection: 'row',
      gap: t.spacing.xs,
    },
    // The check keeps its space when hidden, so selecting a chip never shifts the row; a hidden twin on the right keeps
    // the label centred.
    checkHidden: { opacity: 0 },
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
      <Text
        variant="strong"
        maxFontSizeMultiplier={2}
        style={selected ? undefined : s.checkHidden}
        importantForAccessibility="no"
        accessibilityElementsHidden
        testID="chip-check"
      >
        ✓
      </Text>
      <Text variant="strong" maxFontSizeMultiplier={2}>
        {label}
      </Text>
      {/* Same width as the check, always hidden, so the label stays centred whether or not it is selected. */}
      <Text
        variant="strong"
        maxFontSizeMultiplier={2}
        style={s.checkHidden}
        importantForAccessibility="no"
        accessibilityElementsHidden
        testID="chip-check-balance"
      >
        ✓
      </Text>
    </Pressable>
  );
}
