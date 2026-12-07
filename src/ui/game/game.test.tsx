import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { GameView } from '@/engine/game/types';
import { themes } from '@/theme/themes';
import { feedbackMotionPlan, countdownMotionPlan } from '@/ui/motion/motionPlan';
import { FakeClock } from '../../../test/fakes/clock';
import { FakeHaptics } from '../../../test/fakes/platform';
import { AnswerFeedback } from '../variants';
import { CountdownOverlay, countdownNumber } from './CountdownOverlay';
import { FeedbackLine, feedbackText } from './FeedbackLine';
import { PauseOverlay } from './PauseOverlay';
import { PlayLayout } from './PlayLayout';
import { ProblemLine } from './ProblemLine';
import { Scoreboard } from './Scoreboard';
import { createPlayHaptics } from './playHaptics';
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
    expect(screen.getByText('56 ÷ 8 =')).toBeTruthy();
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

describe('haptics (A34)', () => {
  it('plays only the correct and time-up hints, gated by the setting; never keys or wrong answers', async () => {
    const adapter = new FakeHaptics();
    const h = createPlayHaptics(adapter, theme, true);
    h.onOutcome('wrong');
    h.onOutcome('skipped');
    h.onOutcome('timed_out');
    expect(adapter.played).toEqual([]);
    h.onOutcome('right');
    h.onTimeUp();
    expect(adapter.played).toEqual(['impactLight', 'impactSoft']);

    const off = new FakeHaptics();
    const hOff = createPlayHaptics(off, theme, false);
    hOff.onOutcome('right');
    hOff.onTimeUp();
    expect(off.played).toEqual([]);
  });

  it('pressing keys plays no haptic', async () => {
    const adapter = new FakeHaptics();
    const { Keypad } = jest.requireActual('../variants');
    await render(<Keypad onDigit={jest.fn()} onBackspace={jest.fn()} onSubmit={jest.fn()} submitDisabled={false} />);
    await fireEvent.press(screen.getByLabelText('7'));
    expect(adapter.played).toEqual([]);
  });
});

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

  it('shows the pause overlay while paused', async () => {
    await render(<PlayLayout view={{ ...view, phase: 'paused' }} clock={new FakeClock()} {...handlers} />);
    expect(screen.getByTestId('pause-overlay')).toBeTruthy();
  });
});
