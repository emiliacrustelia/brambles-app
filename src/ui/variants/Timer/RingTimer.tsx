// Lantern Hour Timer: a waning circular arc. The arc length is `strokeDashoffset` driven by
// `progress` (never width, A31), so it steps in Sprint and Versus exactly as the caller writes
// the steps (4-10 a second, default 5). The ring colour never changes (no red, §10.2). Tapping the
// ring pauses the game, so it is a 56 pt button labelled "Pause" (PLAN §6.9, §9.2).
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import type { TimerProps } from '../types';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The ring is a little larger than the minimum tap target so the stroke has room. */
const ringSize = (t: Theme) => t.layout.minTapTarget + t.spacing.sm;

const factory = (t: Theme) =>
  StyleSheet.create({
    box: { width: ringSize(t), height: ringSize(t), alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
    // Two small bars in the middle of the ring: the pause glyph, so the ring reads as a control.
    glyph: { position: 'absolute', flexDirection: 'row', gap: t.spacing.xs },
    bar: { width: t.spacing.xs, height: t.spacing.lg, borderRadius: t.spacing.xxs, backgroundColor: t.colors.textMuted },
  });

export function RingTimer({ progress, onPausePress, accessibilityLabel }: TimerProps) {
  const s = useThemedStyles(factory);
  const theme = useTheme();
  const { colors, borderWidths } = theme;
  const size = ringSize(theme);
  const stroke = borderWidths.outline + 2;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - progress.get()) }));

  const drawing = (
    <>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.sunken} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          testID="ring-arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.progressFill}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={animatedProps}
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      {onPausePress ? (
        <View style={s.glyph} pointerEvents="none">
          <View style={s.bar} />
          <View style={s.bar} />
        </View>
      ) : null}
    </>
  );

  if (!onPausePress) {
    return (
      <View style={s.box} accessible accessibilityRole="timer" accessibilityLabel={accessibilityLabel} accessibilityLiveRegion="none" testID="ring-timer">
        {drawing}
      </View>
    );
  }
  return (
    <Pressable
      style={s.box}
      accessibilityRole="button"
      accessibilityLabel={en.play.pause}
      accessibilityHint={en.themePicker.ringHint(accessibilityLabel)}
      onPress={onPausePress}
      testID="ring-timer"
    >
      {drawing}
    </Pressable>
  );
}
