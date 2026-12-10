import { Pressable, StyleSheet, View } from 'react-native';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Button } from '@/ui/primitives/Button';

const factory = (t: Theme) =>
  StyleSheet.create({
    pause: {
      width: t.layout.minTapTarget,
      height: t.layout.minTapTarget,
      borderRadius: t.radii.md,
      borderWidth: t.borderWidths.control,
      borderColor: t.colors.border,
      backgroundColor: t.colors.raised,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 5,
    },
    bar: { width: 5, height: 18, borderRadius: 2, backgroundColor: t.colors.outline },
    // Wide enough to spot at a glance (playtest 1, finding 1); it keeps its place under the answer.
    skip: { minWidth: t.layout.minTapTarget * 3 },
  });

/** Pause: two bars, labelled "Pause". */
export function PauseButton({ onPress }: { onPress: () => void }) {
  const s = useThemedStyles(factory);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={en.play.pause} onPress={onPress} style={s.pause} testID="pause-button">
      <View style={s.bar} />
      <View style={s.bar} />
    </Pressable>
  );
}

/**
 * Skip: separate from the keypad and quieter than ✓ (raised, not accent); always visible, costs
 * nothing (§2.1, §10.2). The ↷ mark matches the skipped outcome on feedback and results.
 */
export function SkipButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  const s = useThemedStyles(factory);
  return (
    <Button
      label={en.play.skipButton}
      accessibilityLabel={en.play.skip}
      variant="secondary"
      onPress={onPress}
      disabled={disabled}
      style={s.skip}
      testID="skip-button"
    />
  );
}
