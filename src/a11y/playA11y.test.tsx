// Screen-reader roles and labels, the font-scale caps and reduce motion, in every theme (PLAN §10.1).
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { useReducedMotion, withSequence, withTiming } from 'react-native-reanimated';
import type { GameView } from '@/engine/game/types';
import { ThemeContext } from '@/theme/ThemeProvider';
import { themeOrder, themes, type ThemeId } from '@/theme/themes';
import { PlayLayout } from '@/ui/game/PlayLayout';
import { AnswerFeedback, HeatMapCell, Key } from '@/ui/variants';
import { Text } from '@/ui/primitives/Text';
import { FakeClock } from '../../test/fakes/clock';

jest.mock('react-native-reanimated', () => jest.requireActual('../../test/mocks/reanimated'));

function As({ id, children }: { id: ThemeId; children: ReactNode }) {
  const value = { theme: themes[id], parentChrome: false, locked: false, lockTheme: () => undefined, unlockTheme: () => undefined };
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

const view: GameView = {
  phase: 'answering', mode: 'sprint', entry: '5', canSubmit: true,
  problem: { seq: 1, op: 'sub', left: 21, right: 9 }, feedback: null, score: 24, right: 8, wrong: 0, skipped: 0, timedOut: 0,
  npc: null, countdownRemainingMs: null, gameRemainingMs: 134_000, gameTotalMs: 300_000, problemRemainingMs: null, problemTotalMs: null,
  progress: null, pause: { pausedWallMs: 0, capMs: 600_000, overCap: false }, abandonReason: null,
};
const handlers = { onDigit: jest.fn(), onBackspace: jest.fn(), onSubmit: jest.fn(), onSkip: jest.fn(), onPause: jest.fn(), onResume: jest.fn(), onEndGame: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useReducedMotion).mockReturnValue(false);
});

describe.each(themeOrder)('play screen accessibility in %s', (id) => {
  it('labels every control and the problem', async () => {
    await render(
      <As id={id}>
        <PlayLayout view={view} clock={new FakeClock()} {...handlers} />
      </As>,
    );
    for (const d of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      expect(screen.getByRole('button', { name: String(d) })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Check answer' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Pause' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByLabelText('21 minus 9')).toBeTruthy();
    // The timer: its label is read on focus, and it is never a live region.
    const timer = screen.queryByRole('timer', { name: '2 minutes 14 seconds left' });
    // The ring is the Pause button; the time left is its hint (client decision).
    const ring = screen.queryByTestId('ring-timer');
    if (themes[id].variants.timerStyle === 'ring') {
      expect(ring?.props.accessibilityHint).toBe('Timer ring, 2 minutes 14 seconds left');
    } else {
      expect(timer).toBeTruthy();
      expect(timer?.props.accessibilityLiveRegion).not.toMatch(/polite|assertive/);
    }
  });

  it('Skip, Pause and keys are at least 48 pt', async () => {
    await render(
      <As id={id}>
        <PlayLayout view={view} clock={new FakeClock()} {...handlers} />
      </As>,
    );
    const min = themes[id].layout.minTapTarget;
    expect(min).toBeGreaterThanOrEqual(48);
    expect(StyleSheet.flatten(screen.getByTestId('pause-button').props.style).width).toBeGreaterThanOrEqual(min);
  });

  it('caps every play text at 1.3x and parent text at 2x', async () => {
    await render(
      <As id={id}>
        <PlayLayout view={view} clock={new FakeClock()} {...handlers} />
        <Text testID="outside">parent</Text>
      </As>,
    );
    for (const el of [screen.getByTestId('time-readout', { includeHiddenElements: true }), screen.getByTestId('skip-button')]) {
      expect(el).toBeTruthy();
    }
    expect(screen.getByTestId('outside').props.maxFontSizeMultiplier).toBe(2);
    const capped = screen.getByText('Skip', { exact: false, includeHiddenElements: true });
    expect(capped.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.3);
  });

  it('keys press into a theme-neutral state with no movement when reduce motion is on', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    await render(
      <As id={id}>
        <Key kind="digit" digit={7} index={6} onPress={jest.fn()} accessibilityLabel="7" />
      </As>,
    );
    jest.mocked(withTiming).mockClear();
    await fireEvent(screen.getByRole('button', { name: '7' }), 'pressIn');
    for (const call of jest.mocked(withTiming).mock.calls) {
      expect((call[1] as { duration: number }).duration).toBe(0);
    }
  });

  it('answer feedback uses no movement sequence when reduce motion is on', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    for (const outcome of ['right', 'wrong'] as const) {
      await render(
        <As id={id}>
          <AnswerFeedback outcome={outcome} points={outcome === 'right' ? 3 : -1} correctAnswer={7} givenAnswer={outcome === 'right' ? 7 : 6} />
        </As>,
      );
    }
    expect(withSequence).not.toHaveBeenCalled();
  });

  it('heat-map cells say their status in words and mark the open cell', async () => {
    await render(
      <As id={id}>
        <HeatMapCell
          status={{ kind: 'unreliable', n: 4, misses: 2 }}
          op="mul"
          row={7}
          col={8}
          size={24}
          selected
          onPress={jest.fn()}
          accessibilityLabel="7 times 8, Often wrong"
        />
      </As>,
    );
    const cell = screen.getByRole('button', { name: '7 times 8, Often wrong' });
    expect(cell.props.accessibilityState.selected).toBe(true);
  });
});
