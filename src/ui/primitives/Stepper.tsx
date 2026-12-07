import { Pressable, StyleSheet, View } from 'react-native';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from './Text';

export interface StepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
    btn: {
      minWidth: t.layout.minTapTarget,
      minHeight: t.layout.minTapTarget,
      borderRadius: t.radii.md,
      borderWidth: t.borderWidths.control,
      borderColor: t.colors.border,
      backgroundColor: t.colors.raised,
      alignItems: 'center',
      justifyContent: 'center',
    },
    off: { opacity: 0.5, borderStyle: 'dashed' },
    value: { minWidth: 48, textAlign: 'center' },
  });

/** − value + with an adjustable role so screen readers can swipe to change it. */
export function Stepper({ label, value, min, max, step = 1, onChange }: StepperProps) {
  const s = useThemedStyles(factory);
  const down = () => onChange(Math.max(min, value - step));
  const up = () => onChange(Math.min(max, value + step));
  return (
    <View
      style={s.row}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value, text: en.ui.stepperValue(label, value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'increment' ? up() : down())}
    >
      <Pressable accessibilityRole="button" accessibilityLabel={en.ui.decrease} disabled={value <= min} onPress={down} style={[s.btn, value <= min && s.off]}>
        <Text variant="title">−</Text>
      </Pressable>
      <Text variant="numeral" style={s.value} maxFontSizeMultiplier={2}>
        {value}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel={en.ui.increase} disabled={value >= max} onPress={up} style={[s.btn, value >= max && s.off]}>
        <Text variant="title">+</Text>
      </Pressable>
    </View>
  );
}
