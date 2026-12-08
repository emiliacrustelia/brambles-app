// Long run (PLAN §6.9, §15 P2 "timer display within 100 ms of the engine over a 10-min Sprint",
// step 06): a full 10-minute Sprint on the fake clock, with answers, feedback holds and a pause in
// the middle. At every 100 ms step the m:ss readout must equal the engine's remaining time, and
// once a second the bar must equal the engine's stepped fraction. No interval is ever created.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { trackAppTimers, type AppTimerTracker } from '../../../test/play/appTimers';
import { createPlayHarness, type PlayHarness } from '../../../test/play/harness';
import { TIMER_STEP_MS, formatClock, steppedFraction } from '@/engine/game/display';
import { view as viewOf } from '@/engine/game/selectors';
import { ServicesProvider } from '../services';
import { PlayScreen } from './PlayScreen';

jest.mock('react-native-reanimated', () => jest.requireActual('../../../test/mocks/reanimated'));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));

const TOTAL_MS = 600_000;
const STEP = 100;
let h: PlayHarness;
let timers: AppTimerTracker;

beforeEach(() => {
  jest.useFakeTimers();
  timers = trackAppTimers();
});

afterEach(() => {
  h.close();
  timers.restore();
  jest.useRealTimers();
});

function engineRemaining(): number {
  const v = viewOf(h.state(), h.platform.clock.now(), h.platform.wallClock.now());
  return v.gameRemainingMs as number;
}

/** The bar's scaleX as last rendered (the Reanimated stand-in evaluates styles at render). */
function barScale(): number {
  const style = [screen.getByTestId('bar-timer-fill').props.style].flat(Infinity) as { transform?: { scaleX: number }[] }[];
  const t = style.find((x) => x?.transform)?.transform;
  return t ? t[0].scaleX : NaN;
}

describe('PlayScreen long run', () => {
  it('a 10-minute Sprint keeps the readout and the bar on the engine value at every step', async () => {
    const setIntervalSpy = jest.spyOn(globalThis, 'setInterval');
    h = await createPlayHarness({ config: { mode: 'sprint', durationSec: 600, focus: 'off', ops: ['add'] } });
    const gameId = await h.start();
    // A fresh element each time, so a rerender really re-renders (React skips an identical one).
    const tree = () => (
      <ServicesProvider services={h.services}>
        <PlayScreen gameId={gameId} />
      </ServicesProvider>
    );
    await render(tree());
    await act(() => h.advance(3000)); // the 3-2-1
    expect(h.state().phase).toBe('answering');

    let checks = 0;
    let barChecks = 0;
    let maxTimers = 0;
    let paused = false;
    for (let i = 0; h.state().phase !== 'finished'; i++) {
      const phase = h.state().phase;
      // Answer a problem every 4 s; the right-answer hold and the 3-2-1 freeze game time.
      if (phase === 'answering' && i % 40 === 0) {
        const p = h.state().problem;
        if (p) {
          for (const ch of String(p.fact.answer)) await fireEvent.press(screen.getByTestId(`key-${ch}`));
          await fireEvent.press(screen.getByTestId('key-submit'));
        }
      }
      // One 30 s pause in the middle of the game, then Resume.
      if (!paused && phase === 'answering' && engineRemaining() < TOTAL_MS / 2) {
        paused = true;
        await act(() => h.platform.appState.emit('background'));
        await act(() => h.advance(30_000));
        await act(() => h.platform.appState.emit('active'));
        await fireEvent.press(screen.getByText('Resume'));
      }

      await act(() => h.advance(STEP));
      maxTimers = Math.max(maxTimers, timers.count());
      if (h.state().phase !== 'answering') continue;

      const rem = engineRemaining();
      expect(screen.getByTestId('time-readout', { includeHiddenElements: true }).props.children).toBe(formatClock(rem));
      checks++;
      if (i % 10 === 0) {
        await screen.rerender(tree()); // re-evaluate the animated style from the shared value
        const shown = barScale();
        expect(shown).toBe(steppedFraction(rem, TOTAL_MS));
        // In time units the bar is never more than one step (200 ms) ahead of the engine.
        expect(shown * TOTAL_MS - rem).toBeGreaterThanOrEqual(0);
        expect(shown * TOTAL_MS - rem).toBeLessThan(TIMER_STEP_MS);
        barChecks++;
      }
    }

    expect(paused).toBe(true);
    expect(checks).toBeGreaterThan(5_000); // most of the 6 000 answering steps
    expect(barChecks).toBeGreaterThanOrEqual(500);
    expect(maxTimers).toBeLessThanOrEqual(2); // one wake-up timer and one display timeout
    expect(setIntervalSpy).not.toHaveBeenCalled();
  }, 120_000);
});
