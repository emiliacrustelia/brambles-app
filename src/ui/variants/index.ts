import { ANSWER_FEEDBACK_PLACEHOLDERS } from './AnswerFeedback';
import { ANSWER_SLOT_PLACEHOLDERS } from './AnswerSlot';
import { COUNTDOWN_PROGRESS_PLACEHOLDERS } from './CountdownProgress';
import { HEAT_MAP_CELL_PLACEHOLDERS } from './HeatMapCell';
import { KEY_PLACEHOLDERS } from './Key';
import { OPPONENT_BADGE_PLACEHOLDERS } from './OpponentBadge';
import { SCREEN_BACKGROUND_PLACEHOLDERS } from './ScreenBackground';
import { TIMER_PLACEHOLDERS } from './Timer';
import type { PlaceholderVariant } from './placeholders';

export { AnswerFeedback, ANSWER_FEEDBACK } from './AnswerFeedback';
export { AnswerSlot, ANSWER_SLOTS } from './AnswerSlot';
export { CountdownProgress, COUNTDOWN_PROGRESS } from './CountdownProgress';
export { Decorations, DECORATIONS } from './Decorations';
export { HeatMapCell, HEAT_MAP_CELLS } from './HeatMapCell';
export { Key, KEYS } from './Key';
export { Keypad } from './Key/Keypad';
export { OpponentBadge, OPPONENT_ICONS } from './OpponentBadge';
export { ScreenBackground, SCREEN_BACKGROUNDS } from './ScreenBackground';
export { Timer, TIMERS } from './Timer';

/** Every variant value that renders the Sunny Squares implementation for now (Increment 3 clears this). */
export const ALL_PLACEHOLDERS: readonly PlaceholderVariant[] = [
  ...ANSWER_SLOT_PLACEHOLDERS,
  ...TIMER_PLACEHOLDERS,
  ...KEY_PLACEHOLDERS,
  ...COUNTDOWN_PROGRESS_PLACEHOLDERS,
  ...HEAT_MAP_CELL_PLACEHOLDERS,
  ...ANSWER_FEEDBACK_PLACEHOLDERS,
  ...SCREEN_BACKGROUND_PLACEHOLDERS,
  ...OPPONENT_BADGE_PLACEHOLDERS,
];
