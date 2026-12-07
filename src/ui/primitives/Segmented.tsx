import { Pressable, StyleSheet, View } from 'react-native';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from './Text';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedProps<T extends string> {
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: t.spacing.xs },
    seg: {
      flex: 1,
      minHeight: t.layout.minTapTarget,
      paddingHorizontal: t.spacing.sm,
      borderRadius: t.radii.md,
      borderWidth: t.borderWidths.control,
      borderColor: t.colors.border,
      backgroundColor: t.colors.raised,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: t.spacing.xs,
    },
    // Selected is never colour alone: filled, a check mark and the selected state.
    selected: { backgroundColor: t.colors.accentSoft, borderWidth: t.borderWidths.outline + 1 },
  });

export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  const s = useThemedStyles(factory);
  return (
    <View style={s.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on, selected: on }}
            onPress={() => onChange(o.value)}
            style={[s.seg, on && s.selected]}
          >
            {on ? <Text variant="strong">✓</Text> : null}
            <Text variant="strong" maxFontSizeMultiplier={2}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
