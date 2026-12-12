import { useTheme } from '@/theme/useTheme';
import type { AnswerSlotProps, AnswerSlotRegistry } from '../types';
import { DigitSquares } from './DigitSquares';
import { Pill, StoneSlot } from './WholeAnswerSlots';

export const ANSWER_SLOTS: AnswerSlotRegistry = {
  digitSquares: DigitSquares,
  stoneSlot: StoneSlot,
  pill: Pill,
};

export function AnswerSlot(props: AnswerSlotProps) {
  const Impl = ANSWER_SLOTS[useTheme().variants.answerSlot];
  return <Impl {...props} />;
}
