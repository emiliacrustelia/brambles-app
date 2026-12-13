import { Pressable, StyleSheet, View } from 'react-native';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from './Text';
import { useLargeText } from './useLargeText';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedProps<T extends string> {
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Options ignore taps and report the disabled state (e.g. while a choice is being saved). */
  disabled?: boolean;
  /** 'column' puts one option per line, for labels too long to share a row (theme names). Large text always stacks. */
  layout?: 'row' | 'column';
}

const factory = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: t.spacing.xs },
    // Large text: one option per line, full width, so a long label never breaks mid-word.
    stacked: { flexDirection: 'column' },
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
    label: { flexShrink: 1, textAlign: 'center' },
  });

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  layout = 'row',
}: SegmentedProps<T>) {
  const s = useThemedStyles(factory);
  const stacked = useLargeText() || layout === 'column';
  return (
    <View style={[s.row, stacked && s.stacked]} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={`segment-${o.value}`}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on, selected: on, disabled }}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            style={[s.seg, stacked && { flex: 0 }, on && s.selected]}
          >
            {on ? <Text variant="strong">✓</Text> : null}
            <Text variant="strong" maxFontSizeMultiplier={2} style={s.label}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
