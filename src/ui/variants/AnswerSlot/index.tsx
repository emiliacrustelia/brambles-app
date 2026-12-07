import { useTheme } from '@/theme/useTheme';
import { placeholders } from '../placeholders';
import type { AnswerSlotProps, AnswerSlotRegistry } from '../types';
import { DigitSquares } from './DigitSquares';

// StoneSlot (Cairn) and Pill (Squared Paper) arrive in Increment 3.
export const ANSWER_SLOTS: AnswerSlotRegistry = {
  digitSquares: DigitSquares,
  stoneSlot: DigitSquares,
  pill: DigitSquares,
};
export const ANSWER_SLOT_PLACEHOLDERS = placeholders('AnswerSlot', ['stoneSlot', 'pill']);

export function AnswerSlot(props: AnswerSlotProps) {
  const Impl = ANSWER_SLOTS[useTheme().variants.answerSlot];
  return <Impl {...props} />;
}
