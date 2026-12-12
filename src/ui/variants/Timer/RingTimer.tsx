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

const SIZE = 56;
const VIEW = 56;

const factory = (t: Theme) =>
  StyleSheet.create({
    box: { width: SIZE, height: SIZE, minWidth: t.layout.minTapTarget, minHeight: t.layout.minTapTarget, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
    // A small bar in the middle of the ring: the pause glyph, so the ring reads as a control.
    glyph: { position: 'absolute', flexDirection: 'row', gap: 4 },
    bar: { width: 4, height: 14, borderRadius: 2, backgroundColor: t.colors.textMuted },
  });

export function RingTimer({ progress, onPausePress, accessibilityLabel }: TimerProps) {
  const s = useThemedStyles(factory);
  const { colors, borderWidths } = useTheme();
  const stroke = borderWidths.outline + 2;
  const r = (VIEW - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - progress.get()) }));

  const drawing = (
    <>
      <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${VIEW} ${VIEW}`} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Circle cx={VIEW / 2} cy={VIEW / 2} r={r} stroke={colors.sunken} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          testID="ring-arc"
          cx={VIEW / 2}
          cy={VIEW / 2}
          r={r}
          stroke={colors.progressFill}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={animatedProps}
          rotation={-90}
          origin={`${VIEW / 2}, ${VIEW / 2}`}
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
      accessibilityHint={accessibilityLabel}
      onPress={onPausePress}
      testID="ring-timer"
    >
      {drawing}
    </Pressable>
  );
}
