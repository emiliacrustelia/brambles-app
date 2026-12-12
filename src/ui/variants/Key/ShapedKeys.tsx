// Keys for Squared Paper (square), Cairn (pebble) and Lantern Hour (circle). The keypad layout and
// the slot each key occupies are the same in every theme (PLAN §2.1, §10.2); only the face changes.
// Press shows within one frame: a thicker outline and a 2 px settle, no animation to wait for.
// Disabled is a dashed outline and a muted glyph as well as the accessibility state.
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { keyCornersAt, type Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from '@/ui/primitives/Text';
import { boxShadowSupported, shadowStyle } from '@/ui/primitives/shadow';
import type { KeyProps } from '../types';

// Same dimming as the Sunny Squares key, so a disabled key reads alike in every theme.
const DISABLED_OPACITY = 0.55;
const SUBMIT_DISABLED_OPACITY = 0.8;

const factory = (t: Theme) => {
  const height = Math.max(t.layout.keyHeight, t.layout.minTapTarget);
  return StyleSheet.create({
    slot: { flex: 1, height, alignItems: 'center', justifyContent: 'center' },
    face: {
      height,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.raised,
      // Squared Paper and Lantern Hour have borders; Cairn's stones are held by their shadow.
      borderWidth: t.borderWidths.control,
      borderColor: t.colors.border,
    },
    full: { alignSelf: 'stretch' },
    circle: { width: height, height, borderRadius: height / 2 },
    submit: { backgroundColor: t.colors.accent },
    pressed: { borderWidth: t.borderWidths.control + t.borderWidths.hairline, transform: [{ translateY: t.spacing.xxs }] },
    disabled: { borderStyle: 'dashed', opacity: DISABLED_OPACITY },
    submitDisabled: { opacity: SUBMIT_DISABLED_OPACITY },
  });
};

const GLYPH = { backspace: '⌫', submit: '✓' } as const;

function ShapedKey({ shape, kind, digit, index, onPress, disabled, accessibilityLabel }: KeyProps & { shape: 'square' | 'pebble' | 'circle' }) {
  const theme = useTheme();
  const s = useThemedStyles(factory);
  const [tl, tr, br, bl] = keyCornersAt(theme, index);
  const corners: ViewStyle =
    shape === 'circle' ? {} : { borderTopLeftRadius: tl, borderTopRightRadius: tr, borderBottomRightRadius: br, borderBottomLeftRadius: bl };
  const supported = boxShadowSupported();
  const raised = shape === 'pebble' ? shadowStyle(theme.shadows.raised, supported) : null;
  // Cairn on Android 7-8: no boxShadow, so a hairline stands in for the stone's edge.
  const edge: ViewStyle | null = shape === 'pebble' && !supported ? { borderWidth: theme.borderWidths.hairline } : null;
  const text = kind === 'digit' ? String(digit) : GLYPH[kind];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={s.slot}
      testID={`key-${kind === 'digit' ? digit : kind}`}
    >
      {({ pressed }) => (
        <View
          pointerEvents="none"
          style={[
            s.face,
            shape === 'circle' ? s.circle : s.full,
            corners,
            raised,
            edge,
            kind === 'submit' && s.submit,
            pressed && !disabled && s.pressed,
            disabled && s.disabled,
            disabled && kind === 'submit' && s.submitDisabled,
          ]}
          testID={`key-face-${kind === 'digit' ? digit : kind}`}
        >
          <Text variant="numeral" size="key" maxFontSizeMultiplier={1.3} tone={kind === 'submit' ? 'textOnAccent' : 'text'}>
            {text}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export const SquareKey = (props: KeyProps) => <ShapedKey shape="square" {...props} />;
export const PebbleKey = (props: KeyProps) => <ShapedKey shape="pebble" {...props} />;
export const CircleKey = (props: KeyProps) => <ShapedKey shape="circle" {...props} />;
