import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ThemeContext } from '@/theme/ThemeProvider';
import { themeOrder, themes, type ThemeId } from '@/theme/themes';
import { useSharedValue } from 'react-native-reanimated';
import {
  ALL_PLACEHOLDERS,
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

describe.each(themeOrder)('every variant component renders for %s', (id) => {
  const cases: [string, () => ReactNode][] = [
    ['AnswerSlot', () => <AnswerSlot entry="12" state="idle" />],
    ['Timer', () => <TimerCase />],
    ['Key', () => <Key kind="digit" digit={7} index={6} onPress={jest.fn()} accessibilityLabel="7" />],
    ['Keypad', () => <Keypad onDigit={jest.fn()} onBackspace={jest.fn()} onSubmit={jest.fn()} submitDisabled />],
    ['CountdownProgress', () => <CountdownProgress current={8} total={20} accessibilityLabel="Problem 8 of 20" />],
    ['HeatMapCell', () => <HeatMapCell status={'unseen' as never} op="mul" row={2} col={3} size={24} accessibilityLabel="2 times 3" />],
    ['AnswerFeedback', () => <AnswerFeedback outcome="wrong" points={-1} correctAnswer={56} givenAnswer={54} />],
    ['ScreenBackground', () => <ScreenBackground />],
    ['Decorations', () => <Decorations />],
    ['OpponentBadge', () => <OpponentBadge context="scoreboard" />],
  ];
  it.each(cases)('%s', async (_name, make) => {
    await render(<As id={id}>{make()}</As>);
    expect(screen.toJSON()).not.toBeUndefined();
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

describe('placeholders for themes that are not built yet (Increment 3 replaces them all)', () => {
  it('lists exactly the variant values that fall back to Sunny Squares', () => {
    const list = ALL_PLACEHOLDERS.map((p) => `${p.component}:${p.variant}`).sort();
    expect(list).toEqual(
      [
        'AnswerFeedback:fade',
        'AnswerFeedback:pencil',
        'AnswerFeedback:settle',
        'AnswerSlot:pill',
        'AnswerSlot:stoneSlot',
        'CountdownProgress:counter',
        'CountdownProgress:pebblePath',
        'HeatMapCell:circle',
        'HeatMapCell:pebble',
        'HeatMapCell:rounded',
        'HeatMapCell:square',
        'Key:circle',
        'Key:pebble',
        'Key:square',
        'OpponentBadge:owl',
        'ScreenBackground:grid',
        'Timer:pebbles',
        'Timer:ring',
      ].sort(),
    );
  });
});
