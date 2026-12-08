// SessionStore (PLAN §6.5, §2.5, §6.7, C6) over the real repositories (better-sqlite3): a scripted
// Sprint through `send` runs its effects in order, attempts reach the database as they happen,
// completion writes score = SUM(points), and END and the pause cap abandon the game. One wake-up
// timer at most.
import { createPlayHarness, type PlayHarness } from '../../test/play/harness';
import type { Effect } from '@/engine/game/types';
import { getTheme } from '@/theme/themes';
import { createEffectRunner } from './effects';
import { createSessionStore } from './sessionStore';
import type { CreateEffectRunner } from './types';

let h: PlayHarness;
const theme = getTheme('sunnySquares');
const HOLD = theme.motion.wrongAnswerHoldMs;

beforeEach(async () => {
  jest.useFakeTimers();
  h = await createPlayHarness();
});

afterEach(() => {
  h.close();
  jest.useRealTimers();
});

const attempts = (gameId: number) =>
  h.db.prepare('SELECT seq, outcome, points FROM attempt WHERE game_id = ? ORDER BY seq').all(gameId) as {
    seq: number;
    outcome: string;
    points: number;
  }[];
const game = (gameId: number) =>
  h.db.prepare('SELECT status, score, abandon_reason, theme_id FROM game WHERE id = ?').get(gameId) as {
    status: string;
    score: number | null;
    abandon_reason: string | null;
    theme_id: string;
  };

async function flush(): Promise<void> {
  await h.services.session.getState().settled();
}

/** START, then through the 3-2-1 to the first problem. */
function startPlaying() {
  h.services.session.getState().send({ type: 'START', now: h.platform.clock.now() });
  expect(h.state().phase).toBe('countdown');
  h.advance(3000);
  expect(h.state().phase).toBe('answering');
}

describe('SessionStore', () => {
  it('begin starts a ready game with the resolved theme and the profile switches', async () => {
    const gameId = await h.start();
    const s = h.services.session.getState();
    expect(s.state?.phase).toBe('ready');
    expect(s.start).toMatchObject({ gameId, profileId: h.profile.id, seed: 42, sensory: { hapticsOn: true, soundOn: false } });
    expect(s.themeId).toBe('sunnySquares');
    expect(game(gameId)).toMatchObject({ status: 'in_progress', theme_id: 'sunnySquares' });
  });

  it('a scripted Sprint writes each attempt as it happens and completes with score = SUM(points)', async () => {
    const gameId = await h.start();
    startPlaying();

    h.answer(true); // +3
    await flush();
    expect(attempts(gameId)).toEqual([{ seq: 1, outcome: 'right', points: 3 }]);
    h.advance(400); // the right-answer hold

    h.answer(false); // −1
    await flush();
    expect(attempts(gameId)).toHaveLength(2);
    h.advance(HOLD); // the theme's wrongAnswerHoldMs

    h.skip(); // 0
    h.advance(HOLD);
    h.answer(true); // +3
    h.advance(400);
    expect(jest.getTimerCount()).toBeLessThanOrEqual(1);

    // Game time runs only while answering: 180 s of it ends the game.
    h.advance(180_000);
    expect(h.state().phase).toBe('finished');
    await flush();

    const rows = attempts(gameId);
    expect(rows.map((r) => r.outcome)).toEqual(['right', 'wrong', 'skipped', 'right']);
    const sum = rows.reduce((a, r) => a + r.points, 0);
    expect(sum).toBe(5);
    expect(game(gameId)).toMatchObject({ status: 'completed', score: sum });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('runs effects in the order the engine emits them', async () => {
    const seen: Effect['type'][] = [];
    const recording: CreateEffectRunner = (deps) => {
      const inner = createEffectRunner(deps);
      return (effect, ctx) => {
        seen.push(effect.type);
        inner(effect, ctx);
      };
    };
    const store = createSessionStore({
      clock: h.platform.clock,
      repos: h.services.repos,
      haptics: h.platform.haptics,
      sound: h.platform.sound,
      createRunner: recording,
    });
    const started = await h.services.repos.games.start({
      profileId: h.profile.id,
      cardId: h.card.id,
      config: h.card.config,
      configKey: h.card.configKey,
      seed: 7,
      rulesVersion: 1,
      appVersion: '0.1.0',
      themeId: 'sunnySquares',
    });
    const { feedback } = theme;
    store.getState().begin(
      h.card.config,
      { gameId: started.id, seed: 7, profileId: h.profile.id, sensory: { feedback, soundOn: false, hapticsOn: true } },
      { startedAt: started.startedAt, byOp: {} },
      { wrongAnswerHoldMs: HOLD },
    );
    const now = () => h.platform.clock.now();
    store.getState().send({ type: 'START', now: now() });
    expect(seen).toEqual(['scheduleWake']);
    h.advance(3000); // WAKE: countdown over, first problem
    const p = store.getState().state?.problem;
    if (!p) throw new Error('no problem');
    for (const ch of String(p.fact.answer)) store.getState().send({ type: 'DIGIT', digit: Number(ch) as 0, now: now() });
    // Every step re-arms the one wake-up timer for the next deadline (here the game end).
    expect(new Set(seen.slice(1))).toEqual(new Set(['scheduleWake']));
    expect(jest.getTimerCount()).toBe(1);
    seen.length = 0;
    store.getState().send({ type: 'SUBMIT', now: now() });
    expect(seen).toEqual(['persistAttempt', 'feedback', 'scheduleWake']);
    store.getState().end();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('END abandons the game as "user"; attempts already written are kept', async () => {
    const gameId = await h.start();
    startPlaying();
    h.answer(true);
    h.services.session.getState().send({ type: 'END', now: h.platform.clock.now(), wallNow: h.platform.wallClock.now() });
    expect(h.state().phase).toBe('abandoned');
    await flush();
    expect(game(gameId)).toMatchObject({ status: 'abandoned', abandon_reason: 'user', score: null });
    expect(attempts(gameId)).toHaveLength(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('a pause past the 10-minute cap abandons on Resume as "pause_cap"', async () => {
    const gameId = await h.start();
    startPlaying();
    const s = () => h.services.session.getState();
    s().send({ type: 'PAUSE', now: h.platform.clock.now(), wallNow: h.platform.wallClock.now() });
    expect(h.state().phase).toBe('paused');
    h.platform.wallClock.advance(600_001); // the monotonic clock may stop while asleep
    s().send({ type: 'RESUME', now: h.platform.clock.now(), wallNow: h.platform.wallClock.now() });
    expect(h.state().phase).toBe('abandoned');
    await flush();
    expect(game(gameId)).toMatchObject({ status: 'abandoned', abandon_reason: 'pause_cap' });
  });

  it('a pause of exactly 10:00 resumes with a 3-2-1', async () => {
    await h.start();
    startPlaying();
    const s = () => h.services.session.getState();
    s().send({ type: 'PAUSE', now: h.platform.clock.now(), wallNow: h.platform.wallClock.now() });
    h.platform.wallClock.advance(600_000);
    s().send({ type: 'RESUME', now: h.platform.clock.now(), wallNow: h.platform.wallClock.now() });
    expect(h.state().phase).toBe('countdown');
  });

  it('send without a game and end twice are harmless; one wake-up timer replaces the last', async () => {
    const s = () => h.services.session.getState();
    s().send({ type: 'START', now: 0 });
    expect(s().state).toBeNull();
    await h.start();
    s().send({ type: 'START', now: h.platform.clock.now() });
    s().send({ type: 'PAUSE', now: h.platform.clock.now(), wallNow: h.platform.wallClock.now() });
    s().send({ type: 'RESUME', now: h.platform.clock.now(), wallNow: h.platform.wallClock.now() });
    expect(jest.getTimerCount()).toBe(1);
    s().end();
    s().end();
    expect(s().state).toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });
});
