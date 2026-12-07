// Feedback row: the outcome mark (motion) and the neutral text: "+3", "Answer: 56 · −1",
// "Answer: 56 · 0" (PLAN §2.1). Reserves its height when empty so nothing below it moves.
import { StyleSheet, View } from 'react-native';
import type { Outcome, Points } from '@/engine/game/types';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from '@/ui/primitives/Text';
import { AnswerFeedback } from '@/ui/variants';
import { formatScore } from './problemText';

export interface FeedbackLineProps {
  feedback: { outcome: Outcome; points: Points; correctAnswer: number; givenAnswer: number | null } | null;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    row: { minHeight: t.layout.minTapTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.spacing.sm },
  });

export function feedbackText(f: NonNullable<FeedbackLineProps['feedback']>): string {
  if (f.outcome === 'right') return `+${f.points}`;
  return `${en.play.answerIs(f.correctAnswer)} · ${f.points > 0 ? `+${f.points}` : formatScore(f.points)}`;
}

/** Screen-reader announcement for the same feedback (§10.1). */
export function feedbackAnnouncement(f: NonNullable<FeedbackLineProps['feedback']>): string {
  switch (f.outcome) {
    case 'right':
      return en.play.announceRight;
    case 'wrong':
      return en.play.announceWrong(f.correctAnswer);
    case 'skipped':
      return en.play.announceSkipped(f.correctAnswer);
    default:
      return en.play.announceTimedOut(f.correctAnswer);
  }
}

export function FeedbackLine({ feedback }: FeedbackLineProps) {
  const s = useThemedStyles(factory);
  if (!feedback) return <View style={s.row} testID="feedback-line" />;
  return (
    <View style={s.row} testID="feedback-line" accessible accessibilityLabel={feedbackAnnouncement(feedback)} accessibilityLiveRegion="polite">
      <AnswerFeedback {...feedback} />
      <Text variant="strong" size="scoreHud" maxFontSizeMultiplier={1.3}>
        {feedbackText(feedback)}
      </Text>
    </View>
  );
}
