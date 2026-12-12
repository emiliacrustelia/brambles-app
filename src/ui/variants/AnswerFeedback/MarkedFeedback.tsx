// Pencil (Squared Paper), Settle (Cairn) and Fade (Lantern Hour) answer feedback (PLAN §9.3, §6.9).
// All three show the same outcome glyph in the same labelled mark as Hop, so the outcome never
// relies on colour; they differ only in how it arrives, and each plays once and never repeats.
//   Pencil: the tick is drawn on like a stroke; a wrong answer shows the given answer softly struck
//           through, with the correct fact beside it.
//   Settle: the stone nods 4 px once; the correct answer appears "engraved" below.
//   Fade:   a cross-fade only, nothing moves.
// With reduced motion every one of them becomes a cross-fade (`motion.reducedMotion`).
// Hidden extra text is not read: the mark's label carries the outcome and the feedback line says
// "Answer: 56".
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import type { Outcome } from '@/engine/game/types';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { HOP_DISTANCE } from '@/ui/motion/motionPlan';
import { useReduceMotion } from '@/ui/motion/useReduceMotion';
import { Text } from '@/ui/primitives/Text';
import type { AnswerFeedbackProps } from '../types';
import { OUTCOME_GLYPH } from './Hop';

const LABEL: Record<Outcome, string> = {
  right: en.play.outcomeRight,
  wrong: en.play.outcomeWrong,
  skipped: en.play.outcomeSkipped,
  timed_out: en.play.outcomeTimedOut,
};

const factory = (t: Theme) =>
  StyleSheet.create({
    column: { alignItems: 'center', gap: t.spacing.xs },
    row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
    mark: {
      minWidth: t.layout.minTapTarget - 16,
      height: t.layout.minTapTarget - t.spacing.md,
      paddingHorizontal: t.spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: t.radii.pill,
      borderWidth: t.borderWidths.control || t.borderWidths.hairline,
      borderColor: t.colors.border,
      backgroundColor: t.colors.raised,
    },
    right: { borderColor: t.colors.status.correct },
    wrong: { borderColor: t.colors.status.wrong, borderStyle: 'dashed' },
    other: { borderColor: t.colors.status.skip, borderStyle: 'dotted' },
    struck: { textDecorationLine: 'line-through', color: t.colors.textMuted },
    engraved: { color: t.colors.textMuted, textShadowColor: t.colors.raised, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 },
  });

// The tick's own drawing box: path coordinates, its length for the dash, and the box size.
const TICK_BOX = 22;
const CHECK = 'M4 11 L9 16 L18 5';
const CHECK_LENGTH = 24;
const AnimatedPath = Animated.createAnimatedComponent(Path);

function useArrival(kind: 'pencil' | 'settle' | 'fade') {
  const theme = useTheme();
  const reduce = useReduceMotion();
  const fade = kind === 'fade' || reduce;
  const opacity = useSharedValue(fade ? 0 : 1);
  const y = useSharedValue(0);
  const draw = useSharedValue(kind === 'pencil' && !reduce ? 0 : 1);

  useEffect(() => {
    const duration = theme.motion.durations.feedback;
    if (fade) {
      opacity.set(withTiming(1, { duration: reduce ? theme.motion.durations.transition : duration }));
    } else if (kind === 'settle') {
      const easing = Easing.bezier(...theme.motion.easing.enter);
      y.set(withSequence(withTiming(HOP_DISTANCE, { duration: duration / 2, easing }), withTiming(0, { duration: duration / 2, easing })));
    } else {
      draw.set(withTiming(1, { duration, easing: Easing.bezier(...theme.motion.easing.standard) }));
    }
    // One play per mount: the play screen remounts this for each feedback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const style = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ translateY: y.get() }] }));
  const pathProps = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LENGTH * (1 - draw.get()) }));
  return { style, pathProps };
}

function Feedback({ kind, outcome, correctAnswer, givenAnswer }: AnswerFeedbackProps & { kind: 'pencil' | 'settle' | 'fade' }) {
  const s = useThemedStyles(factory);
  const { colors, borderWidths } = useTheme();
  const { style, pathProps } = useArrival(kind);
  const showAnswer = outcome !== 'right';
  const tick = kind === 'pencil' && outcome === 'right';

  const mark = (
    <Animated.View
      accessible
      accessibilityLabel={LABEL[outcome]}
      style={[s.mark, outcome === 'right' ? s.right : outcome === 'wrong' ? s.wrong : s.other, style]}
      testID="answer-feedback"
    >
      {tick ? (
        <Svg width={TICK_BOX} height={TICK_BOX} viewBox={`0 0 ${TICK_BOX} ${TICK_BOX}`} importantForAccessibility="no-hide-descendants">
          <AnimatedPath
            testID="pencil-tick"
            d={CHECK}
            stroke={colors.text}
            strokeWidth={borderWidths.outline + 0.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            strokeDasharray={`${CHECK_LENGTH} ${CHECK_LENGTH}`}
            animatedProps={pathProps}
          />
        </Svg>
      ) : (
        <Text variant="strong" maxFontSizeMultiplier={1.3}>
          {OUTCOME_GLYPH[outcome]}
        </Text>
      )}
    </Animated.View>
  );

  if (kind === 'pencil') {
    return (
      <View style={s.row}>
        {mark}
        {outcome === 'wrong' && givenAnswer !== null ? (
          <View style={s.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Text variant="numeral" size="scoreHud" style={s.struck} testID="pencil-struck">
              {givenAnswer}
            </Text>
            <Text variant="numeral" size="scoreHud" testID="pencil-correct">
              {correctAnswer}
            </Text>
          </View>
        ) : null}
      </View>
    );
  }
  if (kind === 'settle' && showAnswer) {
    return (
      <View style={s.column}>
        {mark}
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text variant="numeral" size="scoreHud" style={s.engraved} testID="settle-engraved">
            {correctAnswer}
          </Text>
        </View>
      </View>
    );
  }
  return mark;
}

export const Pencil = (props: AnswerFeedbackProps) => <Feedback kind="pencil" {...props} />;
export const Settle = (props: AnswerFeedbackProps) => <Feedback kind="settle" {...props} />;
export const Fade = (props: AnswerFeedbackProps) => <Feedback kind="fade" {...props} />;
