// Idle check (PLAN §12.4 "two things to confirm", §12.5, §14.3): the results screen runs no
// animation, interval or app timeout while it sits idle for 2 minutes. This is a component test; an
// Instruments or Android Profiler look needs a device and has not been done.
import { act, render, screen } from '@testing-library/react-native';
import { trackAppTimers } from '../../../test/play/appTimers';
import { createPlayHarness, type PlayHarness } from '../../../test/play/harness';
import { ServicesProvider } from '../services';
import { ResultsScreen } from './ResultsScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Redirect: () => null,
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(cb, [cb]);
  },
}));

let h: PlayHarness;
afterEach(() => {
  h.close();
  jest.useRealTimers();
});

describe('ResultsScreen idle', () => {
  it('holds no app timer and no interval for 2 minutes of fake time', async () => {
    jest.useFakeTimers();
    h = await createPlayHarness();
    const gameId = await h.start();
    await h.services.repos.games.complete(gameId, { score: 0, gameMs: 180_000, pausedMs: 0, npc: null, versusResult: null });
    const game = await h.services.repos.games.get(gameId);
    if (game === null) throw new Error('game fixture');
    expect(game.status).toBe('completed');

    const timers = trackAppTimers();
    try {
      await render(
        <ServicesProvider services={h.services}>
          <ResultsScreen game={game} fromHistory={false} onDone={jest.fn()} onBack={jest.fn()} onPlayAgain={jest.fn()} onFactMap={jest.fn()} />
        </ServicesProvider>,
      );
      await screen.findByTestId('results-title');
      await act(async () => {});
      expect(timers.count()).toBe(0);
      await act(async () => {
        jest.advanceTimersByTime(120_000);
      });
      expect(timers.count()).toBe(0);
    } finally {
      timers.restore();
    }
  });
});
