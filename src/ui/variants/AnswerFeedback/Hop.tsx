// Sunny Squares AnswerFeedback: the outcome mark hops 4 px once (never repeats, never shakes,
// never red). With reduced motion the hop becomes a cross-fade (PLAN §6.9, §10.1). The mark is a
// glyph so the outcome never relies on colour: ✓ right, ✕ wrong, ↷ skipped, ⏱ ran out.
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { en } from '@/i18n/en';
import type { Outcome } from '@/engine/game/types';
import type { Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { feedbackMotionPlan } from '@/ui/motion/motionPlan';
import { useReduceMotion } from '@/ui/motion/useReduceMotion';
import { Text } from '@/ui/primitives/Text';
import type { AnswerFeedbackProps } from '../types';

export const OUTCOME_GLYPH: Record<Outcome, string> = { right: '✓', wrong: '✕', skipped: '↷', timed_out: '⏱' };
const OUTCOME_LABEL: Record<Outcome, string> = {
  right: en.play.outcomeRight,
  wrong: en.play.outcomeWrong,
  skipped: en.play.outcomeSkipped,
  timed_out: en.play.outcomeTimedOut,
};

const factory = (t: Theme) =>
  StyleSheet.create({
    mark: {
      minWidth: t.layout.minTapTarget - 16,
      height: 36,
      paddingHorizontal: t.spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: t.radii.pill,
      borderWidth: t.borderWidths.control,
      borderColor: t.colors.border,
      backgroundColor: t.colors.raised,
    },
    right: { borderColor: t.colors.status.correct },
    wrong: { borderColor: t.colors.status.wrong, borderStyle: 'dashed' },
    other: { borderColor: t.colors.status.skip, borderStyle: 'dotted' },
  });

export function Hop({ outcome }: AnswerFeedbackProps) {
  const theme = useTheme();
  const s = useThemedStyles(factory);
  const reduce = useReduceMotion();
  const plan = feedbackMotionPlan(theme, reduce);
  const y = useSharedValue(0);
  const opacity = useSharedValue(plan.kind === 'fade' ? 0 : 1);

  useEffect(() => {
    const easing = Easing.bezier(...theme.motion.easing.enter);
    if (plan.kind === 'hop') {
      y.set(withSequence(withTiming(-plan.distance, { duration: plan.durationMs / 2, easing }), withTiming(0, { duration: plan.durationMs / 2, easing })));
    } else if (plan.kind === 'fade') {
      opacity.set(withTiming(1, { duration: plan.durationMs }));
    }
    // One play per mount: the play screen remounts this for each feedback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ translateY: y.get() }] }));
  return (
    <Animated.View
      accessible
      accessibilityLabel={OUTCOME_LABEL[outcome]}
      style={[s.mark, outcome === 'right' ? s.right : outcome === 'wrong' ? s.wrong : s.other, animated]}
      testID="answer-feedback"
    >
      <Text variant="strong" maxFontSizeMultiplier={1.3}>
        {OUTCOME_GLYPH[outcome]}
      </Text>
    </Animated.View>
  );
}
