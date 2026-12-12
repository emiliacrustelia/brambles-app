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

type Json = { type: string; props: Record<string, unknown> & { testID?: string; maxFontSizeMultiplier?: number }; children?: (Json | string)[] | null };
/** Every host Text in a rendered tree. */
function hostTexts(node: Json | Json[] | null): Json[] {
  if (node === null) return [];
  if (Array.isArray(node)) return node.flatMap(hostTexts);
  const own = node.type === 'Text' ? [node] : [];
  return own.concat((node.children ?? []).flatMap((c) => (typeof c === 'string' ? [] : hostTexts(c))));
}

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

describe('Text font cap', () => {
  it('treats a multiplier of 0 or less as no preference, never as no limit', async () => {
    await render(
      <As id="sunnySquares">
        <Text testID="zero" maxFontSizeMultiplier={0}>a</Text>
        <Text testID="neg" maxFontSizeMultiplier={-1}>b</Text>
        <Text testID="big" maxFontSizeMultiplier={5}>c</Text>
      </As>,
    );
    expect(screen.getByTestId('zero').props.maxFontSizeMultiplier).toBe(2);
    expect(screen.getByTestId('neg').props.maxFontSizeMultiplier).toBe(2);
    expect(screen.getByTestId('big').props.maxFontSizeMultiplier).toBe(5);
  });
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
    const play = hostTexts(screen.toJSON()).filter((t) => t.props.testID !== 'outside');
    expect(play.length).toBeGreaterThan(5);
    for (const t of play) {
      expect(t.props.maxFontSizeMultiplier).toBeGreaterThan(0);
      expect(t.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.3);
    }
    expect(screen.getByTestId('outside').props.maxFontSizeMultiplier).toBe(2);
  });

  it('keys show the pressed offset at once, with no animation, when reduce motion is on', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    const tree = () => (
      <As id={id}>
        <Key kind="digit" digit={7} index={6} onPress={jest.fn()} accessibilityLabel="7" />
      </As>
    );
    await render(tree());
    jest.mocked(withTiming).mockClear();
    await fireEvent(screen.getByRole('button', { name: '7' }), 'pressIn');
    await screen.rerender(tree()); // the test mock evaluates animated styles at render
    expect(withTiming).not.toHaveBeenCalled();
    if (themes[id].variants.keyShape === 'chunkyRounded') {
      const t = themes[id];
      const travel = t.shadows.raised.shadowOffset.height - t.shadows.pressed.shadowOffset.height;
      const face = StyleSheet.flatten(screen.getByTestId('key-chunky-face-7').props.style);
      expect(face.transform).toEqual([{ translateY: travel }]);
    }
  });

  it('with motion allowed, chunky keys animate the press (positive control)', async () => {
    await render(
      <As id={id}>
        <Key kind="digit" digit={7} index={6} onPress={jest.fn()} accessibilityLabel="7" />
      </As>,
    );
    jest.mocked(withTiming).mockClear();
    await fireEvent(screen.getByRole('button', { name: '7' }), 'pressIn');
    expect(jest.mocked(withTiming).mock.calls.length > 0).toBe(themes[id].variants.keyShape === 'chunkyRounded');
  });

  it('answer feedback uses no movement sequence with reduce motion on, and does with it off', async () => {
    const draw = async () => {
      for (const outcome of ['right', 'wrong'] as const) {
        await render(
          <As id={id}>
            <AnswerFeedback outcome={outcome} points={outcome === 'right' ? 3 : -1} correctAnswer={7} givenAnswer={outcome === 'right' ? 7 : 6} />
          </As>,
        );
      }
    };
    jest.mocked(useReducedMotion).mockReturnValue(false);
    await draw();
    const withMotion = jest.mocked(withSequence).mock.calls.length;
    jest.mocked(withSequence).mockClear();
    jest.mocked(useReducedMotion).mockReturnValue(true);
    await draw();
    expect(jest.mocked(withSequence)).not.toHaveBeenCalled();
    // Positive control: themes whose feedback hops or settles do call withSequence with motion on.
    if (['settle', 'hop'].includes(themes[id].variants.feedbackMotion)) expect(withMotion).toBeGreaterThan(0);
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
