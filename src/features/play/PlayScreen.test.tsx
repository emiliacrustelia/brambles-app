// Play screen (PLAN §2.5, §6.6, §6.9–§6.11, §8.2, A33, A34) over the real repositories: START on
// mount, pause on AppState change and on Android Back, at most one wake-up timer and one display
// timeout, haptics for correct and time-up only (and never with haptics off), keep-awake during
// countdown and play only, results after the last write, End game and the pause cap.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { trackAppTimers, type AppTimerTracker } from '../../../test/play/appTimers';
import { createPlayHarness, type PlayHarness } from '../../../test/play/harness';
import { getTheme } from '@/theme/themes';
import { ServicesProvider } from '../services';
import { PlayScreen } from './PlayScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Redirect: ({ href }: { href: string }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID="redirect">{href}</Text>;
  },
}));
const mockRouter = (jest.requireMock('expo-router') as { router: Record<'push' | 'replace' | 'back', jest.Mock> }).router;

const theme = getTheme('sunnySquares');
let h: PlayHarness;
type BackListener = Parameters<typeof BackHandler.addEventListener>[1];
let backHandlers: BackListener[];
let timers: AppTimerTracker;

beforeEach(() => {
  jest.useFakeTimers();
  timers = trackAppTimers();
  jest.clearAllMocks();
  backHandlers = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    backHandlers.push(handler);
    return { remove: () => backHandlers.splice(backHandlers.indexOf(handler), 1) };
  });
});

afterEach(() => {
  h.close();
  timers.restore();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function mount(opts: Parameters<typeof createPlayHarness>[0] = {}): Promise<number> {
  h = await createPlayHarness(opts);
  const gameId = await h.start();
  await render(
    <ServicesProvider services={h.services}>
      <PlayScreen gameId={gameId} />
    </ServicesProvider>,
  );
  return gameId;
}

const phase = () => h.state().phase;

/** Timers the app itself holds (the Worklets mock's animation frames are not counted). */
const appTimerCount = () => timers.count();
const advance = (ms: number) => act(() => h.advance(ms));

async function type(value: number) {
  for (const ch of String(value)) await fireEvent.press(screen.getByTestId(`key-${ch}`));
  await fireEvent.press(screen.getByTestId('key-submit'));
}

function problemAnswer(): number {
  const p = h.state().problem;
  if (!p) throw new Error('no problem on screen');
  return p.fact.answer;
}

describe('PlayScreen', () => {
  it('sends START on mount and runs the 3-2-1 into the first problem', async () => {
    await mount();
    expect(phase()).toBe('countdown');
    expect(h.platform.keepAwake.active).toBe(true);
    expect(h.platform.frameRate.calls).toEqual(['request']);
    await advance(3000);
    expect(phase()).toBe('answering');
    expect(h.state().problem).not.toBeNull();
  });

  it('keeps at most one wake-up timer and one display timeout alive', async () => {
    await mount();
    // The 3-2-1: the wake-up timer (countdown end) and the next-second display tick.
    expect(appTimerCount()).toBe(2);
    await advance(1000);
    expect(appTimerCount()).toBeLessThanOrEqual(2);
    await advance(2000);
    // Answering: the wake-up timer (game end) and usePlayClock's next timer step.
    expect(appTimerCount()).toBe(2);
    await type(problemAnswer());
    expect(appTimerCount()).toBeLessThanOrEqual(2);
    await advance(400);
    expect(appTimerCount()).toBeLessThanOrEqual(2);
    await advance(5_000);
    expect(appTimerCount()).toBeLessThanOrEqual(2);
  });

  it('leaving the active AppState pauses; coming back does not resume; Resume runs a new 3-2-1', async () => {
    await mount();
    await advance(3000);
    const first = h.state().problem?.shownAtNow;
    await act(() => h.platform.appState.emit('background'));
    expect(phase()).toBe('paused');
    expect(screen.getByTestId('pause-overlay')).toBeTruthy();
    expect(h.platform.keepAwake.active).toBe(false);
    expect(h.platform.frameRate.calls).toEqual(['request', 'release']);

    await act(() => h.platform.appState.emit('active'));
    expect(phase()).toBe('paused');

    await fireEvent.press(screen.getByText('Resume'));
    expect(phase()).toBe('countdown');
    expect(h.platform.keepAwake.active).toBe(true);
    await advance(3000);
    expect(phase()).toBe('answering');
    // The problem on screen at the pause was voided (A6): a new one is shown after the 3-2-1.
    expect(h.state().problem?.shownAtNow).not.toBe(first);
  });

  it('"inactive" (calls, Control Centre) pauses too', async () => {
    await mount();
    await advance(3000);
    await act(() => h.platform.appState.emit('inactive'));
    expect(phase()).toBe('paused');
  });

  it('Android Back pauses instead of leaving', async () => {
    await mount();
    await advance(3000);
    expect(backHandlers).toHaveLength(1);
    let handled: boolean | null | undefined;
    await act(() => {
      handled = backHandlers[0]({} as Parameters<BackListener>[0]);
    });
    expect(handled).toBe(true);
    expect(phase()).toBe('paused');
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('haptics play for a correct answer and time-up only', async () => {
    await mount({ config: { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add'] } });
    await advance(3000);
    await type(problemAnswer());
    expect(h.platform.haptics.played).toEqual([theme.feedback.haptics.correct]);
    await advance(400);
    await type(problemAnswer() + 1);
    await advance(theme.motion.wrongAnswerHoldMs);
    await fireEvent.press(screen.getByTestId('skip-button'));
    await advance(theme.motion.wrongAnswerHoldMs);
    expect(h.platform.haptics.played).toEqual([theme.feedback.haptics.correct]);
    await advance(180_000);
    expect(phase()).toBe('finished');
    expect(h.platform.haptics.played).toEqual([theme.feedback.haptics.correct, theme.feedback.haptics.timeUp]);
  });

  it('never plays haptics when the profile has them off', async () => {
    await mount({ hapticsOn: false });
    await advance(3000);
    await type(problemAnswer());
    await advance(180_400);
    expect(phase()).toBe('finished');
    expect(h.platform.haptics.played).toEqual([]);
  });

  it('sound is silent with the profile switch off, even for a correct answer and time-up', async () => {
    await mount();
    expect(h.platform.sound.preloaded).toEqual([]);
    await advance(3000);
    await type(problemAnswer());
    await advance(180_400);
    expect(h.platform.sound.played).toEqual([]);
  });

  it('with sound on: the theme set is preloaded; keys follow onKey; correct and time-up play; wrong and skip never do', async () => {
    await mount({ soundOn: true, config: { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add'] } });
    const { sound } = theme.feedback;
    expect(h.platform.sound.preloaded).toEqual([sound.set]);
    await advance(3000);
    const answer = problemAnswer();
    await type(answer);
    const keys = String(answer).length;
    const keyPlays = sound.onKey ? Array<{ clip: 'key'; volume: number }>(keys).fill({ clip: 'key', volume: sound.volume }) : [];
    expect(h.platform.sound.played).toEqual([...keyPlays, { clip: 'correct', volume: sound.volume }]);
    const before = h.platform.sound.played.length;
    await advance(400);
    await fireEvent.press(screen.getByTestId('skip-button'));
    await advance(theme.motion.wrongAnswerHoldMs);
    await type(problemAnswer() + 1);
    await advance(theme.motion.wrongAnswerHoldMs);
    const after = h.platform.sound.played.slice(before);
    expect(after.filter((p) => p.clip !== 'key')).toEqual([]);
    await advance(180_000);
    expect(h.platform.sound.played.at(-1)).toEqual({ clip: 'timeUp', volume: sound.volume });
  });

  it('no key click for a digit the engine ignores (a 4th digit)', async () => {
    await mount({ soundOn: true });
    await advance(3000);
    for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByTestId('key-1'));
    expect(h.state().entry).toBe('111');
    const keys = h.platform.sound.played.filter((p) => p.clip === 'key');
    expect(keys).toHaveLength(theme.feedback.sound.onKey ? 3 : 0);
  });

  it('starting a game for a child with sound off unloads the sound set', async () => {
    await mount();
    expect(h.platform.sound.preloaded).toEqual([]);
    expect(h.platform.sound.unloads).toBe(1);
  });

  it('a tap during feedback continues after 0.5 s', async () => {
    await mount();
    await advance(3000);
    await type(problemAnswer() + 1);
    expect(phase()).toBe('feedback');
    await fireEvent.press(screen.getByTestId('feedback-continue'));
    expect(phase()).toBe('feedback'); // too early
    await act(() => {
      h.platform.clock.advance(500);
    });
    await fireEvent.press(screen.getByTestId('feedback-continue'));
    expect(phase()).toBe('answering');
  });

  it('finishing releases keep-awake and the 60 Hz request (A32) and replaces play with results after the writes settle', async () => {
    const gameId = await mount();
    await advance(3000);
    await type(problemAnswer());
    await advance(180_400);
    expect(phase()).toBe('finished');
    expect(h.platform.keepAwake.active).toBe(false);
    expect(h.platform.frameRate.calls).toEqual(['request', 'release']);
    await act(async () => {
      await h.services.session.getState().settled();
    });
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/child/[profileId]/results/[gameId]',
      params: { profileId: String(h.profile.id), gameId: String(gameId) },
    });
    const row = h.db.prepare('SELECT status, score FROM game WHERE id = ?').get(gameId);
    expect(row).toEqual({ status: 'completed', score: 3 });
  });

  it('End game (with its confirm) abandons the game and goes home', async () => {
    const gameId = await mount();
    await advance(3000);
    await fireEvent.press(screen.getByTestId('pause-button'));
    await fireEvent.press(screen.getByText('End game'));
    await fireEvent.press(screen.getByText('End game'));
    expect(phase()).toBe('abandoned');
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/child/[profileId]', params: { profileId: String(h.profile.id) } });
    await act(async () => {
      await h.services.session.getState().settled();
    });
    expect(h.db.prepare('SELECT status, abandon_reason FROM game WHERE id = ?').get(gameId)).toEqual({
      status: 'abandoned',
      abandon_reason: 'user',
    });
  });

  it('a pause past 10 minutes shows the cap message before Resume; OK abandons it as pause_cap', async () => {
    const gameId = await mount();
    await advance(3000);
    await act(() => h.platform.appState.emit('background'));
    await act(() => {
      h.platform.wallClock.advance(600_001);
      h.platform.appState.emit('active');
    });
    expect(screen.getByText("This game was paused for a long time, so it won't be scored.")).toBeTruthy();
    expect(screen.queryByText('Resume')).toBeNull();
    await fireEvent.press(screen.getByText('OK'));
    expect(phase()).toBe('abandoned');
    await act(async () => {
      await h.services.session.getState().settled();
    });
    expect(h.db.prepare('SELECT status, abandon_reason FROM game WHERE id = ?').get(gameId)).toEqual({
      status: 'abandoned',
      abandon_reason: 'pause_cap',
    });
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/child/[profileId]', params: { profileId: String(h.profile.id) } });
  });

  it('End game leaves a one-time abandoned-game notice for the child home', async () => {
    await mount();
    await advance(3000);
    await fireEvent.press(screen.getByTestId('pause-button'));
    await fireEvent.press(screen.getByText('End game'));
    await fireEvent.press(screen.getByText('End game'));
    expect(h.services.appStore.getState().notices).toEqual([expect.objectContaining({ kind: 'game_abandoned', profileId: h.profile.id })]);
  });

  it('Versus: the scoreboard shows the NPC scoring while the child is idle', async () => {
    await mount({ config: { mode: 'versus', npc: { preset: 'hard' }, focus: 'off', ops: ['mul'] } });
    await advance(3000);
    const name = theme.variants.opponent.name;
    expect(screen.getByTestId('score-npc', { includeHiddenElements: true })).toHaveTextContent(`${name} 0`);
    await advance(20_000);
    expect(h.state().npc!.score).not.toBe(0);
    expect(screen.getByTestId('score-npc', { includeHiddenElements: true })).toHaveTextContent(`${name} ${h.state().npc!.score}`.replace('-', '−'));
    expect(appTimerCount()).toBeLessThanOrEqual(2);
  });

  it('Countdown: "Problem k of 20" advances on each timeout and the 20th leads to results', async () => {
    const gameId = await mount({ config: { mode: 'countdown', perProblemSec: 2, focus: 'off', ops: ['add'] } });
    await advance(3000);
    expect(screen.getByLabelText('Problem 1 of 20')).toBeTruthy();
    await advance(2000 + theme.motion.wrongAnswerHoldMs);
    expect(screen.getByLabelText('Problem 2 of 20')).toBeTruthy();
    for (let k = 2; k <= 20; k++) await advance(2000 + theme.motion.wrongAnswerHoldMs);
    expect(phase()).toBe('finished');
    await act(async () => {
      await h.services.session.getState().settled();
    });
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/child/[profileId]/results/[gameId]',
      params: { profileId: String(h.profile.id), gameId: String(gameId) },
    });
    // 20 problems, each with a fresh 2 s sweep that the Reanimated test mock steps frame by frame.
  }, 30_000);

  it('without a live session for this game it goes to the start screen', async () => {
    h = await createPlayHarness();
    await render(
      <ServicesProvider services={h.services}>
        <PlayScreen gameId={999} />
      </ServicesProvider>,
    );
    expect(screen.getByTestId('redirect')).toBeTruthy();
  });

  it('unmounting mid-game ends it and clears the session', async () => {
    const gameId = await mount();
    await advance(3000);
    await act(() => screen.unmount());
    expect(h.services.session.getState().state).toBeNull();
    expect(h.platform.keepAwake.active).toBe(false);
    await h.services.session.getState().settled();
    expect(h.db.prepare('SELECT status FROM game WHERE id = ?').get(gameId)).toEqual({ status: 'abandoned' });
    expect(appTimerCount()).toBe(0);
  });
});
