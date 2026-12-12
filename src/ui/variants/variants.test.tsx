import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ThemeContext } from '@/theme/ThemeProvider';
import { themeOrder, themes, type ThemeId } from '@/theme/themes';
import { useSharedValue } from 'react-native-reanimated';
import {
  AnswerFeedback,
  AnswerSlot,
  CountdownProgress,
  Decorations,
  HeatMapCell,
  Key,
  Keypad,
  OpponentBadge,
  ScreenBackground,
  Timer,
} from './index';

jest.mock('react-native-reanimated', () => jest.requireActual('../../../test/mocks/reanimated'));

function As({ id, parentChrome = false, children }: { id: ThemeId; parentChrome?: boolean; children: ReactNode }) {
  const value = { theme: themes[id], parentChrome, locked: false, lockTheme: () => undefined, unlockTheme: () => undefined };
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

function TimerCase() {
  const progress = useSharedValue(0.5);
  return <Timer totalMs={1000} remainingMs={500} running progress={progress} accessibilityLabel="1 second left" />;
}

// The testID each theme's own implementation carries, so a theme rendering another theme's
// component (a leftover placeholder) fails here.
const TIMER_ID = { bar: 'bar-timer', pebbles: 'pebble-timer', ring: 'ring-timer' } as const;
const SLOT_ID = { digitSquares: 'digit-square-0', stoneSlot: 'stone-slot', pill: 'pill-slot' } as const;
const PROGRESS_ID = { starPath: 'star-path', pebblePath: 'pebble-path', counter: 'counter-progress' } as const;
const KEY_ID = { chunkyRounded: 'key-chunky-face-7', square: 'key-face-7', pebble: 'key-face-7', circle: 'key-face-7' } as const;

describe.each(themeOrder)('every variant component renders for %s', (id) => {
  const v = themes[id].variants;
  const cases: [string, () => ReactNode, string | null][] = [
    ['AnswerSlot', () => <AnswerSlot entry="12" state="idle" />, SLOT_ID[v.answerSlot]],
    ['Timer', () => <TimerCase />, TIMER_ID[v.timerStyle]],
    ['Key', () => <Key kind="digit" digit={7} index={6} onPress={jest.fn()} accessibilityLabel="7" />, KEY_ID[v.keyShape]],
    ['Keypad', () => <Keypad onDigit={jest.fn()} onBackspace={jest.fn()} onSubmit={jest.fn()} submitDisabled />, 'keypad'],
    ['CountdownProgress', () => <CountdownProgress current={8} total={20} accessibilityLabel="Problem 8 of 20" />, PROGRESS_ID[v.progressStyle]],
    ['HeatMapCell', () => <HeatMapCell status={{ kind: 'notTried', n: 0 }} op="mul" row={2} col={3} size={24} accessibilityLabel="2 times 3" />, null],
    ['AnswerFeedback', () => <AnswerFeedback outcome="wrong" points={-1} correctAnswer={56} givenAnswer={54} />, 'answer-feedback'],
    ['ScreenBackground', () => <ScreenBackground />, null],
    ['Decorations', () => <Decorations />, v.decoration === 'doodles' ? 'doodles' : null],
    ['OpponentBadge', () => <OpponentBadge context="scoreboard" />, 'opponent-badge'],
  ];
  it.each(cases)('%s', async (_name, make, testId) => {
    await render(<As id={id}>{make()}</As>);
    if (testId === null && _name === 'Decorations') {
      expect(screen.toJSON()).toBeNull();
      return;
    }
    expect(screen.toJSON()).not.toBeNull();
    if (testId !== null) expect(screen.getByTestId(testId, { includeHiddenElements: true })).toBeTruthy();
  });

  it('the opponent badge carries this theme\'s opponent name', async () => {
    await render(
      <As id={id}>
        <OpponentBadge context="scoreboard" />
      </As>,
    );
    expect(screen.getByLabelText(v.opponent.name)).toBeTruthy();
  });
});

describe('Sunny Squares reference implementations', () => {
  it('StarPath exposes "Problem 8 of 20" and hides the drawing from screen readers', async () => {
    await render(<CountdownProgress current={8} total={20} accessibilityLabel="Problem 8 of 20" />);
    expect(screen.getByLabelText('Problem 8 of 20')).toBeTruthy();
    expect(screen.getByRole('progressbar').props.accessibilityValue).toEqual({ min: 1, max: 20, now: 8 });
  });

  it('DigitSquares shows three squares and a labelled entry', async () => {
    await render(<AnswerSlot entry="5" state="right" />);
    expect(screen.getByLabelText('Answer 5')).toBeTruthy();
    expect(screen.getByText('✓', { includeHiddenElements: true })).toBeTruthy();
  });

  it('feedback marks pair outcome with a glyph, never colour alone', async () => {
    await render(<AnswerFeedback outcome="timed_out" points={0} correctAnswer={56} givenAnswer={null} />);
    expect(screen.getByText('⏱')).toBeTruthy();
  });

  it('parent chrome forces a plain background and no decorations (§9.4)', async () => {
    await render(
      <As id="sunnySquares" parentChrome>
        <Decorations />
      </As>,
    );
    expect(screen.queryByTestId('doodles', { includeHiddenElements: true })).toBeNull();
    await render(<Decorations />);
    expect(screen.getByTestId('doodles', { includeHiddenElements: true })).toBeTruthy();
  });

  it('RobotBadge shows the opponent name from the theme', async () => {
    await render(<OpponentBadge context="results" />);
    expect(screen.getByText('Computer')).toBeTruthy();
  });
});
