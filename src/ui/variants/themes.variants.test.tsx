// Increment 3 variant implementations (PLAN §9.3, §9.5, §6.9): no placeholder remains, and each
// new variant keeps its accessibility and timing rules.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { TIMER_STEPS_PER_SECOND } from '@/engine/game/display';
import { ThemeContext } from '@/theme/ThemeProvider';
import { keyCornersAt, themeOrder, themes, type ThemeId } from '@/theme/themes';
import { cellCorners } from './HeatMapCell/ShapedHeatMapCell';
import { gridPath } from './ScreenBackground/Grid';
import { pebbleCount } from './Timer/PebbleTimer';
import {
  ANSWER_FEEDBACK,
  ANSWER_SLOTS,
  AnswerFeedback,
  AnswerSlot,
  COUNTDOWN_PROGRESS,
  CountdownProgress,
  HEAT_MAP_CELLS,
  HeatMapCell,
  KEYS,
  Key,
  Keypad,
  OPPONENT_ICONS,
  OpponentBadge,
  SCREEN_BACKGROUNDS,
  TIMERS,
  Timer,
} from './index';

jest.mock('react-native-reanimated', () => jest.requireActual('../../../test/mocks/reanimated'));

function As({ id, children }: { id: ThemeId; children: ReactNode }) {
  const value = { theme: themes[id], parentChrome: false, locked: false, lockTheme: () => undefined, unlockTheme: () => undefined };
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

function Clock({ value, total, onPause }: { value: number; total: number; onPause?: () => void }) {
  const progress = useSharedValue(value);
  return <Timer totalMs={total} remainingMs={total} running progress={progress} onPausePress={onPause} accessibilityLabel="time left" />;
}

describe('no placeholder remains', () => {
  it('every registry value has its own implementation and the placeholder module is gone', () => {
    const registries = [ANSWER_FEEDBACK, ANSWER_SLOTS, COUNTDOWN_PROGRESS, HEAT_MAP_CELLS, KEYS, OPPONENT_ICONS, SCREEN_BACKGROUNDS, TIMERS];
    for (const registry of registries) {
      const impls = Object.values(registry);
      expect(new Set(impls).size).toBe(impls.length);
    }
    expect(existsSync(join(__dirname, 'placeholders.ts'))).toBe(false);
  });

  it('every theme variant value maps to a registry entry', () => {
    for (const id of themeOrder) {
      const v = themes[id].variants;
      for (const found of [
        ANSWER_SLOTS[v.answerSlot],
        TIMERS[v.timerStyle],
        KEYS[v.keyShape],
        COUNTDOWN_PROGRESS[v.progressStyle],
        HEAT_MAP_CELLS[v.heatCellShape],
        ANSWER_FEEDBACK[v.feedbackMotion],
        SCREEN_BACKGROUNDS[v.background],
        OPPONENT_ICONS[v.opponent.icon],
      ]) {
        expect(found).toBeDefined();
      }
    }
  });
});

describe('timers', () => {
  it('pebbleCount: one stone per second up to 20, otherwise 10 (Q12)', () => {
    expect(pebbleCount(2000)).toBe(2);
    expect(pebbleCount(5000)).toBe(5);
    expect(pebbleCount(20000)).toBe(20);
    expect(pebbleCount(21000)).toBe(10);
    expect(pebbleCount(120000)).toBe(10);
  });

  it('PebbleTimer draws the counted stones and empties them stepwise', async () => {
    await render(
      <As id="cairn">
        <Clock value={0.5} total={4000} />
      </As>,
    );
    expect(screen.getAllByTestId(/^pebble-fill-/)).toHaveLength(4);
    const opacity = (i: number) => StyleSheet.flatten(screen.getByTestId(`pebble-fill-${i}`).props.style).opacity;
    expect([0, 1, 2, 3].map(opacity)).toEqual([1, 1, 0, 0]);
    expect(screen.getByLabelText('time left')).toBeTruthy();
  });

  it('long clocks show 10 stones', async () => {
    await render(
      <As id="cairn">
        <Clock value={1} total={60000} />
      </As>,
    );
    expect(screen.getAllByTestId(/^pebble-fill-/)).toHaveLength(10);
  });

  it('RingTimer moves strokeDashoffset (not width) and a tap sends pause', async () => {
    const onPause = jest.fn();
    await render(
      <As id="lanternHour">
        <Clock value={0.25} total={60000} onPause={onPause} />
      </As>,
    );
    const arc = screen.getByTestId('ring-arc', { includeHiddenElements: true });
    // strokeDashoffset is circumference x (1 - progress), with r from the ring's own geometry.
    const theme = themes.lanternHour;
    const size = theme.layout.minTapTarget + theme.spacing.sm;
    const r = (size - (theme.borderWidths.outline + 2)) / 2;
    expect(Number(arc.props.strokeDashoffset)).toBeCloseTo(2 * Math.PI * r * (1 - 0.25), 6);
    expect(arc.props).not.toHaveProperty('width');
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(onPause).toHaveBeenCalledTimes(1);
  });

  it('RingTimer is a plain timer without a pause handler', async () => {
    await render(
      <As id="lanternHour">
        <Clock value={1} total={60000} />
      </As>,
    );
    expect(screen.getByLabelText('time left')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('the shared step grid is 4-10 steps a second for Sprint and Versus', () => {
    expect(TIMER_STEPS_PER_SECOND).toBeGreaterThanOrEqual(4);
    expect(TIMER_STEPS_PER_SECOND).toBeLessThanOrEqual(10);
  });
});

describe('answer slots, keys, progress', () => {
  it('Pill shows the whole answer, a mark that is not colour alone and a static caret', async () => {
    await render(
      <As id="lanternHour">
        <AnswerSlot entry="144" state="wrong" />
      </As>,
    );
    expect(screen.getByText('144')).toBeTruthy();
    expect(screen.getByText('✕', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText('Answer 144')).toBeTruthy();
    expect(screen.queryByTestId('pill-caret')).toBeNull();
    await render(
      <As id="lanternHour">
        <AnswerSlot entry="7" state="idle" />
      </As>,
    );
    expect(screen.getByTestId('pill-caret')).toBeTruthy();
  });

  it('StoneSlot is labelled when empty', async () => {
    await render(
      <As id="cairn">
        <AnswerSlot entry="" state="idle" />
      </As>,
    );
    expect(screen.getByLabelText('Answer, empty')).toBeTruthy();
    expect(screen.getByTestId('stone-slot')).toBeTruthy();
  });

  it('pebble keys use the theme corners', async () => {
    await render(
      <As id="cairn">
        <Key kind="digit" digit={1} index={1} onPress={jest.fn()} accessibilityLabel="1" />
      </As>,
    );
    const [tl, tr, br, bl] = keyCornersAt(themes.cairn, 1);
    expect(StyleSheet.flatten(screen.getByTestId('key-face-1').props.style)).toMatchObject({
      borderTopLeftRadius: tl,
      borderTopRightRadius: tr,
      borderBottomRightRadius: br,
      borderBottomLeftRadius: bl,
    });
  });

  it('circle keys use keyHeight as the diameter', async () => {
    await render(
      <As id="lanternHour">
        <Key kind="digit" digit={1} index={0} onPress={jest.fn()} accessibilityLabel="1" />
      </As>,
    );
    const face = StyleSheet.flatten(screen.getByTestId('key-face-1').props.style);
    expect(face.width).toBe(Math.max(themes.lanternHour.layout.keyHeight, themes.lanternHour.layout.minTapTarget));
    expect(face.borderRadius).toBe(face.width / 2);
  });

  it('a disabled key does not fire and reports its state', async () => {
    const onPress = jest.fn();
    await render(
      <As id="squaredPaper">
        <Key kind="submit" index={11} onPress={onPress} disabled accessibilityLabel="Check answer" />
      </As>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Check answer' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('the keypad has the same order in every theme', async () => {
    for (const id of themeOrder) {
      await render(
        <As id={id}>
          <Keypad onDigit={jest.fn()} onBackspace={jest.fn()} onSubmit={jest.fn()} submitDisabled={false} />
        </As>,
      );
      const labels = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
      expect(labels).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Delete', '0', 'Check answer']);
    }
  });

  it('every progress variant exposes "Problem 8 of 20"; Counter shows it as text', async () => {
    for (const id of ['squaredPaper', 'lanternHour', 'cairn'] as const) {
      await render(
        <As id={id}>
          <CountdownProgress current={8} total={20} accessibilityLabel="Problem 8 of 20" />
        </As>,
      );
      expect(screen.getByLabelText('Problem 8 of 20')).toBeTruthy();
    }
    await render(
      <As id="squaredPaper">
        <CountdownProgress current={8} total={20} accessibilityLabel="Problem 8 of 20" />
      </As>,
    );
    expect(screen.getByText('Problem 8 of 20')).toBeTruthy();
  });
});

describe('heat cells, feedback, background, opponent', () => {
  it('every heat shape keeps the selected state', async () => {
    for (const id of ['squaredPaper', 'cairn', 'lanternHour'] as const) {
      await render(
        <As id={id}>
          <HeatMapCell status={{ kind: 'unreliable', n: 4, misses: 2 }} op="mul" row={1} col={2} size={24} selected onPress={jest.fn()} accessibilityLabel="1 times 2" />
        </As>,
      );
      expect(screen.getByRole('button', { name: '1 times 2' })).toHaveProp('accessibilityState', { selected: true });
    }
  });

  it('cellCorners: square uses the theme radius, circle is half the edge, pebbles differ by cell', () => {
    expect(cellCorners('square', 24, 0, 0, 0)).toEqual({ borderRadius: 0 });
    expect(cellCorners('circle', 24, 5, 0, 0)).toEqual({ borderRadius: 12 });
    expect(cellCorners('pebble', 24, 5, 0, 0)).not.toEqual(cellCorners('pebble', 24, 5, 0, 1));
  });

  it('pencil, settle and fade keep the labelled outcome glyph', async () => {
    for (const id of ['squaredPaper', 'cairn', 'lanternHour'] as const) {
      await render(
        <As id={id}>
          <AnswerFeedback outcome="wrong" points={-1} correctAnswer={56} givenAnswer={54} />
        </As>,
      );
      expect(screen.getByLabelText('Not this time')).toBeTruthy();
    }
  });

  it('pencil strikes the given answer and shows the correct one beside it', async () => {
    await render(
      <As id="squaredPaper">
        <AnswerFeedback outcome="wrong" points={-1} correctAnswer={56} givenAnswer={54} />
      </As>,
    );
    expect(screen.getByTestId('pencil-struck', { includeHiddenElements: true })).toHaveTextContent('54');
    expect(screen.getByTestId('pencil-correct', { includeHiddenElements: true })).toHaveTextContent('56');
  });

  it('pencil draws the tick on; settle engraves the answer', async () => {
    await render(
      <As id="squaredPaper">
        <AnswerFeedback outcome="right" points={3} correctAnswer={56} givenAnswer={56} />
      </As>,
    );
    expect(screen.getByTestId('pencil-tick', { includeHiddenElements: true })).toBeTruthy();
    await render(
      <As id="cairn">
        <AnswerFeedback outcome="timed_out" points={0} correctAnswer={56} givenAnswer={null} />
      </As>,
    );
    expect(screen.getByTestId('settle-engraved', { includeHiddenElements: true })).toHaveTextContent('56');
  });

  it('the opponent is "Owl" in Lantern Hour and "Computer" elsewhere (Q15)', async () => {
    await render(
      <As id="lanternHour">
        <OpponentBadge context="results" />
      </As>,
    );
    expect(screen.getByText('Owl')).toBeTruthy();
    for (const id of ['squaredPaper', 'cairn', 'sunnySquares'] as const) {
      await render(
        <As id={id}>
          <OpponentBadge context="scoreboard" />
        </As>,
      );
      expect(screen.getByText('Computer')).toBeTruthy();
    }
  });

  it('gridPath draws straight lines at the grid size', () => {
    expect(gridPath(30, 30, 14)).toBe('M14 0V30M28 0V30M0 14H30M0 28H30');
    expect(gridPath(30, 30, 0)).toBe('');
  });
});
