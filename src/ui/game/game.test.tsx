import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { GameView } from '@/engine/game/types';
import { themes } from '@/theme/themes';
import { feedbackMotionPlan, countdownMotionPlan } from '@/ui/motion/motionPlan';
import { FakeClock } from '../../../test/fakes/clock';
import { AnswerFeedback } from '../variants';
import { CountdownOverlay, countdownNumber } from './CountdownOverlay';
import { FeedbackLine, feedbackText } from './FeedbackLine';
import { PauseOverlay } from './PauseOverlay';
import { KEYPAD_FRAME_HEIGHT } from './keypadFrame';
import { PlayLayout } from './PlayLayout';
import { ProblemLine } from './ProblemLine';
import { Scoreboard } from './Scoreboard';
import { spokenProblem } from './problemText';

jest.mock('react-native-reanimated', () => jest.requireActual('../../../test/mocks/reanimated'));

const theme = themes.sunnySquares;

describe('ProblemLine', () => {
  it('speaks problems in words (§3.3)', async () => {
    expect(spokenProblem('add', 12, 9)).toBe('12 plus 9');
    expect(spokenProblem('sub', 21, 9)).toBe('21 minus 9');
    expect(spokenProblem('mul', 7, 8)).toBe('7 times 8');
    expect(spokenProblem('div', 56, 8)).toBe('56 divided by 8');
    await render(<ProblemLine op="div" left={56} right={8} />);
    expect(screen.getByLabelText('56 divided by 8')).toBeTruthy();
    expect(screen.getByText('56')).toBeTruthy();
    expect(screen.getByText('8 =')).toBeTruthy();
  });
});

describe('Scoreboard leader (§2.4)', () => {
  it('the leader carries the accent pill and the chevron; a tie has neither', async () => {
    await render(<Scoreboard score={24} npc={{ score: 21, leader: 'you' }} />);
    expect(screen.getByTestId('leader-you', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('leader-npc', { includeHiddenElements: true })).toBeNull();
    await screen.rerender(<Scoreboard score={24} npc={{ score: 27, leader: 'npc' }} />);
    expect(screen.getByTestId('leader-npc', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('score-npc', { includeHiddenElements: true })).toHaveTextContent(/27/);
    await screen.rerender(<Scoreboard score={27} npc={{ score: 27, leader: 'tie' }} />);
    expect(screen.queryByTestId('leader-you', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('leader-npc', { includeHiddenElements: true })).toBeNull();
  });
});

describe('Scoreboard leader pill corners (step 07)', () => {
  // On the Pixel the pill sometimes had square corners. A side with no fill and no testID is
  // layout-only, so Android flattens it away; when it later becomes the leader, the rebuilt view
  // can miss the unchanged borderRadius. Both sides must never be flattened.
  it('both sides are kept as real views whether leading or not, so the rounded corners survive a lead change', async () => {
    await render(<Scoreboard score={3} npc={{ score: 3, leader: 'tie' }} />);
    const sides = () => screen.getAllByTestId(/^(side|leader)-(you|npc)$/, { includeHiddenElements: true });
    expect(sides()).toHaveLength(2);
    for (const v of sides()) expect(v.props.collapsable).toBe(false);
    await screen.rerender(<Scoreboard score={6} npc={{ score: 3, leader: 'you' }} />);
    for (const v of sides()) expect(v.props.collapsable).toBe(false);
    const pill = StyleSheet.flatten(screen.getByTestId('leader-you', { includeHiddenElements: true }).props.style);
    expect(pill.borderRadius).toBe(theme.radii.md);
    expect(pill.backgroundColor).toBe(theme.colors.accent);
  });
});

describe('Scoreboard', () => {
  it('shows a true minus for negative scores', async () => {
    await render(<Scoreboard score={-2} />);
    expect(screen.getByText('−2')).toBeTruthy();
    expect(screen.getByLabelText('Score −2')).toBeTruthy();
  });
  it('Versus shows "You 24 · Computer 21" with a chevron beside the leader', async () => {
    await render(<Scoreboard score={24} npc={{ score: 21, leader: 'you' }} />);
    expect(screen.getByText('You 24')).toBeTruthy();
    expect(screen.getByText('Computer 21')).toBeTruthy();
    expect(screen.getAllByTestId('leader-chevron', { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.getByLabelText(/You are ahead/)).toBeTruthy();
  });
  it('a tie has no chevron', async () => {
    await render(<Scoreboard score={3} npc={{ score: 3, leader: 'tie' }} />);
    expect(screen.queryByTestId('leader-chevron', { includeHiddenElements: true })).toBeNull();
  });
});

describe('FeedbackLine', () => {
  const base = { givenAnswer: 1 };
  it('uses neutral wording', () => {
    expect(feedbackText({ ...base, outcome: 'right', points: 3, correctAnswer: 56 })).toBe('+3');
    expect(feedbackText({ ...base, outcome: 'wrong', points: -1, correctAnswer: 56 })).toBe('Answer: 56 · −1');
    expect(feedbackText({ ...base, outcome: 'skipped', points: 0, correctAnswer: 56 })).toBe('Answer: 56 · 0');
    expect(feedbackText({ ...base, outcome: 'timed_out', points: 0, correctAnswer: 56 })).toBe('Answer: 56 · 0');
  });
  it('shows the correct answer large after a miss, with the row height reserved so nothing moves (playtest 1, finding 2)', async () => {
    await render(<FeedbackLine feedback={null} />);
    const emptyHeight = StyleSheet.flatten(screen.getByTestId('feedback-line').props.style).minHeight;
    await screen.rerender(<FeedbackLine feedback={{ ...base, outcome: 'wrong', points: -1, correctAnswer: 56 }} />);
    const number = screen.getByText('56', { includeHiddenElements: true });
    expect(StyleSheet.flatten(number.props.style).fontSize).toBe(theme.typography.sizes.answerDigit);
    expect(screen.getByText('Answer:', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('· −1', { includeHiddenElements: true })).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('feedback-line').props.style).minHeight).toBe(emptyHeight);
    expect(emptyHeight).toBeGreaterThanOrEqual(theme.typography.sizes.answerDigit);
  });
  it('a right answer still shows "+3" at the score size', async () => {
    await render(<FeedbackLine feedback={{ ...base, outcome: 'right', points: 3, correctAnswer: 56 }} />);
    expect(StyleSheet.flatten(screen.getByText('+3', { includeHiddenElements: true }).props.style).fontSize).toBe(theme.typography.sizes.scoreHud);
  });
  it('announces the outcome politely', async () => {
    await render(<FeedbackLine feedback={{ ...base, outcome: 'wrong', points: -1, correctAnswer: 56 }} />);
    expect(screen.getByLabelText('Answer: 56. Minus 1')).toBeTruthy();
  });
});

describe('reduced motion (§6.9)', () => {
  it('swaps the hop and the countdown scale for a fade', () => {
    expect(feedbackMotionPlan(theme, false)).toEqual({ kind: 'hop', distance: 4, durationMs: theme.motion.durations.feedback });
    expect(feedbackMotionPlan(theme, true)).toEqual({ kind: 'fade', durationMs: theme.motion.durations.transition });
    expect(countdownMotionPlan(theme, false).scale).toBe(true);
    expect(countdownMotionPlan(theme, true).scale).toBe(false);
  });
  it('the hop component has no vertical movement when reduced motion is on', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    await render(<AnswerFeedback outcome="right" points={3} correctAnswer={7} givenAnswer={7} />);
    const style = StyleSheet.flatten(screen.getByTestId('answer-feedback').props.style);
    expect(style.transform).toEqual([{ translateY: 0 }]);
    jest.mocked(useReducedMotion).mockReturnValue(false);
  });
});

describe('CountdownOverlay', () => {
  it('shows 3, 2, 1', async () => {
    expect([3000, 2500, 1999, 1000, 1].map(countdownNumber)).toEqual([3, 3, 2, 1, 1]);
    await render(<CountdownOverlay remainingMs={2000} />);
    expect(screen.getByText('2')).toBeTruthy();
  });
});

describe('PauseOverlay', () => {
  it('shows score, Resume, and confirms before ending', async () => {
    const onResume = jest.fn();
    const onEnd = jest.fn();
    await render(<PauseOverlay score={-1} onResume={onResume} onEndGame={onEnd} />);
    expect(screen.getByText('Paused')).toBeTruthy();
    expect(screen.getByText('Score −1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Resume' }));
    expect(onResume).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'End game' }));
    expect(onEnd).not.toHaveBeenCalled();
    expect(screen.getByText('End this game?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'End game' }));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
  it('shows the pause-cap message', async () => {
    await render(<PauseOverlay score={3} onResume={jest.fn()} onEndGame={jest.fn()} capReached />);
    expect(screen.getByText(/paused for a long time/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Resume' })).toBeNull();
  });
});

// Haptics (A34) are the session effect runner's job: src/state/effects.test.ts and
// src/features/play/PlayScreen.test.tsx (keys and wrong answers never play one).

describe('PlayLayout', () => {
  const view: GameView = {
    phase: 'answering', mode: 'sprint', entry: '5', canSubmit: true,
    problem: { seq: 1, op: 'div', left: 56, right: 8 }, feedback: null, score: 24, right: 8, wrong: 0, skipped: 0, timedOut: 0,
    npc: null, countdownRemainingMs: null, gameRemainingMs: 134_000, gameTotalMs: 300_000, problemRemainingMs: null, problemTotalMs: null,
    progress: null, pause: { pausedWallMs: 0, capMs: 600_000, overCap: false }, abandonReason: null,
  };
  const handlers = { onDigit: jest.fn(), onBackspace: jest.fn(), onSubmit: jest.fn(), onSkip: jest.fn(), onPause: jest.fn(), onResume: jest.fn(), onEndGame: jest.fn() };

  it('composes pause, timer, score, problem, answer, Skip and the keypad', async () => {
    jest.useFakeTimers();
    await render(<PlayLayout view={view} clock={new FakeClock()} {...handlers} />);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
    expect(screen.getByRole('timer', { name: '2 minutes 14 seconds left' })).toBeTruthy();
    expect(screen.getByLabelText('56 divided by 8')).toBeTruthy();
    expect(screen.getByLabelText('Answer 5')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Check answer' }).props.accessibilityState.disabled).toBe(false);
    await act(async () => jest.advanceTimersByTime(0));
    jest.useRealTimers();
  });

  it('reserves the same keypad frame height in the default theme (client decision 2026-12-12)', async () => {
    await render(<PlayLayout view={view} clock={new FakeClock()} {...handlers} />);
    expect(StyleSheet.flatten(screen.getByTestId('keypad-frame').props.style).height).toBe(KEYPAD_FRAME_HEIGHT);
  });

  it('Sprint keeps the score in the top bar', async () => {
    await render(<PlayLayout view={view} clock={new FakeClock()} {...handlers} />);
    expect(within(screen.getByTestId('play-header')).getByTestId('scoreboard')).toBeTruthy();
    expect(screen.queryByTestId('versus-row')).toBeNull();
  });

  it('Versus puts the scoreboard on its own row, so the timer bar keeps the full top-bar width (step 06)', async () => {
    // Device finding: beside the scoreboard the bar shrank to about 130 px on a Pixel.
    const versus: GameView = { ...view, mode: 'versus', npc: { score: 21, leader: 'you' } };
    await render(<PlayLayout view={versus} clock={new FakeClock()} {...handlers} />);
    const header = within(screen.getByTestId('play-header'));
    expect(header.getByTestId('bar-timer')).toBeTruthy();
    expect(header.queryByTestId('score-npc')).toBeNull();
    const row = within(screen.getByTestId('versus-row'));
    expect(row.getByTestId('score-you')).toBeTruthy();
    expect(row.getByTestId('score-npc')).toBeTruthy();
  });

  it('shows the pause overlay while paused', async () => {
    await render(<PlayLayout view={{ ...view, phase: 'paused' }} clock={new FakeClock()} {...handlers} />);
    expect(screen.getByTestId('pause-overlay')).toBeTruthy();
  });
});

describe('ProblemLine operator legibility (playtest 1, finding 6)', () => {
  it('draws a distinct glyph per operator, hidden from screen readers, with the spoken label unchanged', async () => {
    const ops = ['add', 'sub', 'mul', 'div'] as const;
    for (const op of ops) {
      await render(<ProblemLine op={op} left={7} right={8} />);
      const glyph = screen.getByTestId(`op-${op}`, { includeHiddenElements: true });
      expect(glyph.props.importantForAccessibility).toBe('no');
      expect(screen.getByLabelText(spokenProblem(op, 7, 8))).toBeTruthy();
      for (const other of ops.filter((o) => o !== op)) {
        expect(screen.queryByTestId(`op-${other}`, { includeHiddenElements: true })).toBeNull();
      }
      await screen.unmount();
    }
  });

  it('the widest problem is one non-wrapping row of left number, operator and right number', async () => {
    await render(<ProblemLine op="div" left={144} right={12} />);
    const row = StyleSheet.flatten(screen.getByTestId('problem-row').props.style);
    expect(row.flexDirection).toBe('row');
    expect(row.flexWrap).toBe('nowrap');
    expect(screen.getByText('144').props.numberOfLines).toBe(1);
    expect(screen.getByText('12 =').props.numberOfLines).toBe(1);
    expect(screen.getByText('144').props.adjustsFontSizeToFit).toBe(true);
    expect(screen.getByLabelText('144 divided by 12')).toBeTruthy();
  });
});
