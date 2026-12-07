// 3-2-1 (PLAN §2.1): a calm fade per number, 1 s each. Not game time. With reduced motion the
// gentle scale-in is dropped and only the fade remains.
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { countdownMotionPlan } from '@/ui/motion/motionPlan';
import { useReduceMotion } from '@/ui/motion/useReduceMotion';
import { Text } from '@/ui/primitives/Text';

export interface CountdownOverlayProps {
  /** 3-2-1 time left in ms (`GameView.countdownRemainingMs`). */
  remainingMs: number;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    fill: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.background },
  });

export function countdownNumber(remainingMs: number): number {
  return Math.min(3, Math.max(1, Math.ceil(remainingMs / 1000)));
}

function Number_({ n }: { n: number }) {
  const theme = useTheme();
  const reduce = useReduceMotion();
  const plan = countdownMotionPlan(theme, reduce);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(plan.scale ? 0.92 : 1);
  useEffect(() => {
    const easing = Easing.bezier(...theme.motion.easing.standard);
    opacity.set(withTiming(1, { duration: plan.durationMs, easing }));
    if (plan.scale) scale.set(withTiming(1, { duration: plan.durationMs, easing }));
    // Runs once per number: the parent keys this component by n.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View style={style} testID="countdown-number">
      <Text variant="numeral" size="resultPoints" maxFontSizeMultiplier={1.3}>
        {en.play.countdownNumber(n)}
      </Text>
    </Animated.View>
  );
}

export function CountdownOverlay({ remainingMs }: CountdownOverlayProps) {
  const s = useThemedStyles(factory);
  const n = countdownNumber(remainingMs);
  return (
    <View style={s.fill} accessibilityLiveRegion="polite" accessibilityLabel={en.play.countdownNumber(n)} accessible testID="countdown-overlay">
      <Number_ key={n} n={n} />
    </View>
  );
}
