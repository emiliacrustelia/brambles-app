import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  /** One solid accent button per screen (§10.2). */
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Spoken label when it must say more than the visible one ("New game, Maya"). */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    base: {
      minHeight: t.layout.minTapTarget,
      minWidth: t.layout.minTapTarget,
      paddingHorizontal: t.spacing.lg,
      borderRadius: t.radii.md,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: t.borderWidths.control,
      borderColor: t.colors.border,
    },
    primary: { backgroundColor: t.colors.accent, boxShadow: t.shadows.raised.boxShadow },
    secondary: { backgroundColor: t.colors.raised },
    quiet: { backgroundColor: 'transparent', borderColor: t.colors.divider, borderWidth: t.borderWidths.hairline },
    pressed: { transform: [{ translateY: 2 }] },
    disabled: { opacity: 0.5, borderStyle: 'dashed' },
  });

export function Button({ label, onPress, variant = 'secondary', disabled, accessibilityLabel, accessibilityHint, testID, style }: ButtonProps) {
  const s = useThemedStyles(factory);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.base, s[variant], pressed && s.pressed, disabled && s.disabled, style]}
    >
      <Text variant="strong" tone={variant === 'primary' ? 'textOnAccent' : 'text'} maxFontSizeMultiplier={2}>
        {label}
      </Text>
    </Pressable>
  );
}
