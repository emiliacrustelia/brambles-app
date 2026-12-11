// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
//
// C7 (variant half): props for the nine theme variant components (PLAN §9.3) and their
// registry types. Each component renders through a registry typed `Record<VariantUnion, Component>`,
// so a new designer variant stops compilation until it is implemented. Variant unions come from
// the designer's themes.ts and are never redefined here. Type-only.
import type { ComponentType, ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import type { CellStatus, Digit, Op, Outcome, Points } from '@/engine/game/types';
import type {
  AnswerSlotVariant,
  BackgroundVariant,
  DecorationVariant,
  FeedbackMotionVariant,
  HeatCellShapeVariant,
  KeyShapeVariant,
  OpponentIcon,
  ProgressVariant,
  TimerVariant,
} from '@/theme/themes';

/** `<Timer>` (§9.3 exactly; A31 stepped for Sprint and Versus, continuous for Countdown). */
export interface TimerProps {
  totalMs: number;
  /** Engine value at the start of this answering segment. */
  remainingMs: number;
  /** False during countdown, feedback and pause. */
  running: boolean;
  /** 1 → 0: set in steps for Sprint and Versus, withTiming for Countdown (§6.9). */
  progress: SharedValue<number>;
  /** The ring variant is also the pause control. */
  onPausePress?: () => void;
  /** "2 minutes 14 seconds left". */
  accessibilityLabel: string;
}

/** `<AnswerSlot>` (§9.3): DigitSquares, StoneSlot, Pill. */
export interface AnswerSlotProps {
  /** Digits typed so far ("" when empty). */
  entry: string;
  /** Default 3 (§2.1). */
  maxDigits?: number;
  state: 'idle' | 'right' | 'wrong';
}

/** Which key of the fixed 4 × 3 layout 1 2 3 / 4 5 6 / 7 8 9 / ⌫ 0 ✓ (§2.1). */
export type KeyKind = 'digit' | 'backspace' | 'submit';

/** `<Key>` (§9.3). `index` is the key's position 0–11 in the layout, for `keyCornersAt(theme, i)`. */
export interface KeyProps {
  kind: KeyKind;
  /** Set when kind is 'digit'. */
  digit?: Digit;
  index: number;
  onPress: () => void;
  disabled?: boolean;
  /** "7", "Delete", "Check answer" (§10.1). */
  accessibilityLabel: string;
}

/** `<Keypad>` (§9.3): same layout in every theme; it never moves (§10.2). */
export interface KeypadProps {
  onDigit: (digit: Digit) => void;
  onBackspace: () => void;
  onSubmit: () => void;
  /** ✓ disabled while the entry is empty (§2.1). */
  submitDisabled: boolean;
  /** Whole keypad disabled outside Answering. */
  disabled?: boolean;
}

/** `<CountdownProgress>` (§9.3, §2.3): "Problem 8 of 20" (paths expose the same text to screen readers). */
export interface CountdownProgressProps {
  /** 1-based problem on screen. */
  current: number;
  total: number;
  accessibilityLabel: string;
}

/** `<HeatMapCell>` (§9.3, §9.5, §7.4). */
export interface HeatMapCellProps {
  status: CellStatus;
  op: Op;
  row: number;
  col: number;
  /** Cell edge in points. */
  size: number;
  /**
   * C7 v2: the cell whose detail the fact map shows (§8.2 Fact maps). Variants mark it with a
   * shape cue (outline or border), never colour alone (§10.2), and expose
   * `accessibilityState.selected`. Absent means false.
   */
  selected?: boolean;
  onPress?: () => void;
  accessibilityLabel: string;
}

/** `<AnswerFeedback>` (§9.3, §2.1): motion only; never red, flashing or sound on a miss. */
export interface AnswerFeedbackProps {
  outcome: Outcome;
  points: Points;
  correctAnswer: number;
  givenAnswer: number | null;
}

/** `<ScreenBackground>` (§9.3): child play and results screens; parent screens always plain. */
export interface ScreenBackgroundProps {
  forcePlain?: boolean;
  children?: ReactNode;
}

/** `<Decorations>` (§9.3): never on the play area. */
export interface DecorationsProps {
  style?: StyleProp<ViewStyle>;
}

/** `<OpponentBadge>` (§9.3, A11): icon and name from `theme.variants.opponent`. */
export interface OpponentBadgeProps {
  context: 'scoreboard' | 'results';
}

// ------------------------------------------------------------------------------- registries

export type AnswerSlotRegistry = Record<AnswerSlotVariant, ComponentType<AnswerSlotProps>>;
export type TimerRegistry = Record<TimerVariant, ComponentType<TimerProps>>;
export type KeyRegistry = Record<KeyShapeVariant, ComponentType<KeyProps>>;
export type CountdownProgressRegistry = Record<ProgressVariant, ComponentType<CountdownProgressProps>>;
export type HeatMapCellRegistry = Record<HeatCellShapeVariant, ComponentType<HeatMapCellProps>>;
export type AnswerFeedbackRegistry = Record<FeedbackMotionVariant, ComponentType<AnswerFeedbackProps>>;
export type ScreenBackgroundRegistry = Record<BackgroundVariant, ComponentType<ScreenBackgroundProps>>;
export type DecorationsRegistry = Record<DecorationVariant, ComponentType<DecorationsProps>>;
export type OpponentIconRegistry = Record<OpponentIcon, ComponentType<OpponentBadgeProps>>;
