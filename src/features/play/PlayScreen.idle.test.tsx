// Idle check (PLAN §12.4, §12.5, §14.3): the paused screen runs no animation, interval or app
// timeout for 2 minutes of fake time (keep-awake is released too). A component test only; no
// Instruments or Profiler pass has been done.
import { act, render, screen } from '@testing-library/react-native';
import { trackAppTimers } from '../../../test/play/appTimers';
import { createPlayHarness, type PlayHarness } from '../../../test/play/harness';
import { ServicesProvider } from '../services';
import { PlayScreen } from './PlayScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Redirect: () => null,
}));

let h: PlayHarness;
afterEach(() => {
  h.close();
  jest.useRealTimers();
});

describe('PlayScreen paused idle', () => {
  it('holds at most the engine wake-up timer, and no interval for 2 minutes of fake time', async () => {
    jest.useFakeTimers();
    h = await createPlayHarness();
    const gameId = await h.start();
    const timers = trackAppTimers();
    try {
      await render(
        <ServicesProvider services={h.services}>
          <PlayScreen gameId={gameId} />
        </ServicesProvider>,
      );
      await act(async () => h.advance(3000));
      await act(() => h.platform.appState.emit('background'));
      expect(h.state().phase).toBe('paused');
      expect(screen.getByTestId('pause-overlay')).toBeTruthy();
      await act(async () => {});
      // The one engine wake-up timer (the pause cap deadline) may stay; no display timer,
      // animation frame or interval runs.
      expect(timers.count()).toBeLessThanOrEqual(1);
      await act(async () => h.advance(110_000));
      expect(h.state().phase).toBe('paused');
      expect(timers.count()).toBeLessThanOrEqual(1);
      expect(h.platform.keepAwake.active).toBe(false);
    } finally {
      timers.restore();
    }
  });
});
