// Sunny Squares key: rounded face over a flat offset shadow (no blur). Pressing moves the face
// down into its shadow by (raised offset - pressed offset) = 3 px, animated on the UI thread with
// the theme's press duration, so a press shows well inside 50 ms (PLAN §6.9).
import { Pressable, StyleSheet, View } from 'react-native';
import { useReduceMotion } from '@/ui/motion/useReduceMotion';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { keyCornersAt, type Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from '@/ui/primitives/Text';
import type { KeyProps } from '../types';

const factory = (t: Theme) => {
  const depth = t.shadows.raised.shadowOffset.height;
  return StyleSheet.create({
    slot: { flex: 1, height: Math.max(t.layout.keyHeight, t.layout.minTapTarget) + depth },
    shadow: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: depth,
      bottom: 0,
      backgroundColor: t.colors.outline,
      opacity: t.shadows.raised.shadowOpacity,
    },
    face: {
      height: Math.max(t.layout.keyHeight, t.layout.minTapTarget),
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: t.borderWidths.control,
      borderColor: t.colors.border,
      backgroundColor: t.colors.raised,
    },
    submit: { backgroundColor: t.colors.accent },
    // Disabled is shown by a dashed outline and a muted glyph as well as the accessibility state.
    disabled: { borderStyle: 'dashed', opacity: 0.55 },
    // ✓ stays easy to find before the first digit (playtest 1, finding 1): the dashed outline and
    // the accessibility state still show it is disabled.
    submitDisabled: { opacity: 0.8 },
  });
};

const GLYPH = { backspace: '⌫', submit: '✓' } as const;

export function ChunkyRoundedKey({ kind, digit, index, onPress, disabled, accessibilityLabel }: KeyProps) {
  const theme = useTheme();
  const s = useThemedStyles(factory);
  const travel = theme.shadows.raised.shadowOffset.height - theme.shadows.pressed.shadowOffset.height;
  const reduce = useReduceMotion();
  const y = useSharedValue(0);
  const [tl, tr, br, bl] = keyCornersAt(theme, index);
  const animated = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  // Reduced motion: the pressed offset is applied at once, not slid into (§6.9).
  const move = (to: number) =>
    reduce ? y.set(to) : y.set(withTiming(to, { duration: theme.motion.durations.press, easing: Easing.bezier(...theme.motion.easing.standard) }));
  const corners = { borderTopLeftRadius: tl, borderTopRightRadius: tr, borderBottomRightRadius: br, borderBottomLeftRadius: bl };
  const text = kind === 'digit' ? String(digit) : GLYPH[kind];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => move(travel)}
      onPressOut={() => move(0)}
      style={s.slot}
      testID={`key-${kind === 'digit' ? digit : kind}`}
    >
      <View pointerEvents="none" style={[s.shadow, corners]} />
      <Animated.View pointerEvents="none" testID={`key-chunky-face-${kind === 'digit' ? digit : kind}`} style={[s.face, corners, kind === 'submit' && s.submit, disabled && s.disabled, disabled && kind === 'submit' && s.submitDisabled, animated]}>
        <Text variant="numeral" size="key" maxFontSizeMultiplier={1.3} tone={kind === 'submit' ? 'textOnAccent' : 'text'}>
          {text}
        </Text>
      </Animated.View>
    </Pressable>
  );
}
