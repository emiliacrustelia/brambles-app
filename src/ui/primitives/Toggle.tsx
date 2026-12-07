import { Pressable, StyleSheet, View } from 'react-native';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from './Text';

export interface ToggleProps {
  label: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    row: { minHeight: t.layout.minTapTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.spacing.md },
    label: { flex: 1 },
    track: {
      width: 56,
      height: 32,
      borderRadius: t.radii.pill,
      borderWidth: t.borderWidths.control,
      borderColor: t.colors.border,
      backgroundColor: t.colors.sunken,
      justifyContent: 'center',
      paddingHorizontal: 2,
    },
    trackOn: { backgroundColor: t.colors.accentSoft },
    knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: t.colors.outline },
    knobOn: { alignSelf: 'flex-end' },
    state: { minWidth: 32 },
  });

/** Switch with a visible On/Off word, so state never relies on colour or position alone. */
export function Toggle({ label, value, onValueChange }: ToggleProps) {
  const s = useThemedStyles(factory);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onValueChange(!value)}
      style={s.row}
    >
      <Text style={s.label} maxFontSizeMultiplier={2}>
        {label}
      </Text>
      <Text variant="caption" tone="textMuted" style={s.state}>
        {value ? en.ui.on : en.ui.off}
      </Text>
      <View style={[s.track, value && s.trackOn]}>
        <View style={[s.knob, value && s.knobOn]} />
      </View>
    </Pressable>
  );
}
