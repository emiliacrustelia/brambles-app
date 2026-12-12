import { useTheme } from '@/theme/useTheme';
import type { AnswerFeedbackProps, AnswerFeedbackRegistry } from '../types';
import { Hop } from './Hop';
import { Fade, Pencil, Settle } from './MarkedFeedback';

export const ANSWER_FEEDBACK: AnswerFeedbackRegistry = {
  hop: Hop,
  pencil: Pencil,
  settle: Settle,
  fade: Fade,
};

export function AnswerFeedback(props: AnswerFeedbackProps) {
  const Impl = ANSWER_FEEDBACK[useTheme().variants.feedbackMotion];
  return <Impl {...props} />;
}
