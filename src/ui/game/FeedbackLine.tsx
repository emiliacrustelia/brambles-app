// Feedback row: the outcome mark (motion) and the neutral text: "+3", "Answer: 56 · −1",
// "Answer: 56 · 0" (PLAN §2.1). After a miss the correct answer is shown at the answer-digit size
// (playtest 1, finding 2). The row reserves that height even when empty, so nothing moves.
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { Outcome, Points } from '@/engine/game/types';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from '@/ui/primitives/Text';
import { AnswerFeedback } from '@/ui/variants';
import { formatScore } from './problemText';

export interface FeedbackLineProps {
  feedback: { outcome: Outcome; points: Points; correctAnswer: number; givenAnswer: number | null } | null;
}

/** Numerals in play are capped at 1.3× font scale (§10.1). */
const NUMERAL_SCALE_CAP = 1.3;

const factory = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.spacing.sm },
    words: { flexDirection: 'row', alignItems: 'baseline', gap: t.spacing.xs },
  });

/** Height of one line of answer-digit numerals, as the Text primitive sets it, at the capped scale. */
function reservedHeight(t: Theme, fontScale: number): number {
  const line = t.typography.sizes.answerDigit * t.typography.lineHeight.tight * 1.15 * Math.min(fontScale, NUMERAL_SCALE_CAP);
  return Math.max(t.layout.minTapTarget, Math.ceil(line));
}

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
  const theme = useTheme();
  const s = useThemedStyles(factory);
  const { fontScale } = useWindowDimensions();
  const row = [s.row, { minHeight: reservedHeight(theme, fontScale) }];
  if (!feedback) return <View style={row} testID="feedback-line" />;
  const points = feedback.points > 0 ? `+${feedback.points}` : formatScore(feedback.points);
  return (
    <View style={row} testID="feedback-line" accessible accessibilityLabel={feedbackAnnouncement(feedback)} accessibilityLiveRegion="polite">
      <AnswerFeedback {...feedback} />
      {feedback.outcome === 'right' ? (
        <Text variant="strong" size="scoreHud" maxFontSizeMultiplier={NUMERAL_SCALE_CAP}>
          {feedbackText(feedback)}
        </Text>
      ) : (
        <View style={s.words}>
          <Text variant="strong" size="scoreHud" maxFontSizeMultiplier={NUMERAL_SCALE_CAP}>
            {en.play.answerLabel}
          </Text>
          <Text variant="numeral" size="answerDigit" maxFontSizeMultiplier={NUMERAL_SCALE_CAP}>
            {String(feedback.correctAnswer)}
          </Text>
          <Text variant="strong" size="scoreHud" tone="textMuted" maxFontSizeMultiplier={NUMERAL_SCALE_CAP}>
            {`· ${points}`}
          </Text>
        </View>
      )}
    </View>
  );
}
