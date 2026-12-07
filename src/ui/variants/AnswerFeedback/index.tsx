import { useTheme } from '@/theme/useTheme';
import { placeholders } from '../placeholders';
import type { AnswerFeedbackProps, AnswerFeedbackRegistry } from '../types';
import { Hop } from './Hop';

// Pencil (Squared Paper), Settle (Cairn) and Fade (Lantern Hour) arrive in Increment 3.
export const ANSWER_FEEDBACK: AnswerFeedbackRegistry = {
  hop: Hop,
  pencil: Hop,
  settle: Hop,
  fade: Hop,
};
export const ANSWER_FEEDBACK_PLACEHOLDERS = placeholders('AnswerFeedback', ['pencil', 'settle', 'fade']);

export function AnswerFeedback(props: AnswerFeedbackProps) {
  const Impl = ANSWER_FEEDBACK[useTheme().variants.feedbackMotion];
  return <Impl {...props} />;
}
