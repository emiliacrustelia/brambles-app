// The session effect runner (PLAN §6.5, §6.10, A34, C6): each Effect becomes the right side effect,
// haptics and sound play only for correct and time-up and only when the profile allows, and a
// failed write never throws into play.
import { FakeClock } from '../../test/fakes/clock';
import { FakeHaptics, FakeSound } from '../../test/fakes/platform';
import type { Repos } from '@/db/types';
import { createGame } from '@/engine/game/step';
import type { AttemptRecord, GameConfig, GameState, GameSummary } from '@/engine/game/types';
import { AppError } from '@/errors/codes';
import { getTheme } from '@/theme/themes';
import { createEffectRunner } from './effects';
import type { EffectContext, SessionSensory, SessionStart } from './types';

const theme = getTheme('sunnySquares');

const ATTEMPT: AttemptRecord = {
  seq: 1,
  op: 'mul',
  factRow: 7,
  factCol: 8,
  leftOperand: 7,
  rightOperand: 8,
  correctAnswer: 56,
  givenAnswer: 56,
  outcome: 'right',
  points: 3,
  shownAtMs: 3000,
  responseMs: 2100,
  firstKeyMs: 900,
  keyPresses: 3,
  afterCountdown: true,
  pick: 'bag',
};

const SUMMARY: GameSummary = { score: 12, gameMs: 180_000, pausedMs: 0, npc: null, versusResult: null };

function gameState(config: GameConfig): GameState {
  return createGame(config, { gameId: 9, seed: 1 }, { startedAt: 0, byOp: {} }, 0, { wrongAnswerHoldMs: 1200 });
}

function setup(sensory: Partial<SessionSensory> = {}, config: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul'] }) {
  const repos = {
    attempts: { insert: jest.fn().mockResolvedValue(undefined), listForGame: jest.fn() },
    games: {
      start: jest.fn(),
      get: jest.fn(),
      complete: jest.fn().mockResolvedValue({ score: 12, prevBest: null, recordState: 'first' }),
      abandon: jest.fn().mockResolvedValue(undefined),
      sweepInProgress: jest.fn(),
    },
  } satisfies Pick<Repos, 'attempts' | 'games'>;
  const haptics = new FakeHaptics();
  const sound = new FakeSound();
  const scheduleWake = jest.fn();
  const run = createEffectRunner({ repos, haptics, sound, clock: new FakeClock(), scheduleWake });
  const start: SessionStart = {
    gameId: 9,
    seed: 1,
    profileId: 4,
    sensory: { feedback: theme.feedback, soundOn: false, hapticsOn: true, ...sensory },
  };
  const ctx: EffectContext = { start, state: gameState(config) };
  return { repos, haptics, sound, scheduleWake, run, ctx };
}

describe('effect runner', () => {
  it('persistAttempt writes the attempt with the game and profile ids', () => {
    const { repos, run, ctx } = setup();
    run({ type: 'persistAttempt', attempt: ATTEMPT }, ctx);
    expect(repos.attempts.insert).toHaveBeenCalledWith(9, 4, ATTEMPT);
  });

  it('finishGame completes the game; Sprint and Versus play the time-up cue, Countdown does not', () => {
    const sprint = setup();
    sprint.run({ type: 'finishGame', summary: SUMMARY }, sprint.ctx);
    expect(sprint.repos.games.complete).toHaveBeenCalledWith(9, SUMMARY);
    expect(sprint.haptics.played).toEqual([theme.feedback.haptics.timeUp]);

    const countdown = setup({}, { mode: 'countdown', perProblemSec: 5, focus: 'off', ops: ['add'] });
    countdown.run({ type: 'finishGame', summary: SUMMARY }, countdown.ctx);
    expect(countdown.repos.games.complete).toHaveBeenCalled();
    expect(countdown.haptics.played).toEqual([]);
  });

  it('abandonGame passes the reason through', () => {
    const { repos, run, ctx } = setup();
    run({ type: 'abandonGame', reason: 'pause_cap' }, ctx);
    expect(repos.games.abandon).toHaveBeenCalledWith(9, 'pause_cap');
  });

  it('haptics play for a right answer and a timed-out problem only (A34)', () => {
    const { haptics, run, ctx } = setup();
    for (const kind of ['right', 'wrong', 'skipped', 'timed_out'] as const) run({ type: 'feedback', kind }, ctx);
    expect(haptics.played).toEqual([theme.feedback.haptics.correct, theme.feedback.haptics.timeUp]);
  });

  it('haptics_on off silences every haptic', () => {
    const { haptics, run, ctx } = setup({ hapticsOn: false });
    run({ type: 'feedback', kind: 'right' }, ctx);
    run({ type: 'feedback', kind: 'timed_out' }, ctx);
    run({ type: 'finishGame', summary: SUMMARY }, ctx);
    expect(haptics.played).toEqual([]);
  });

  it('a "none" hint plays nothing', () => {
    const feedback = { ...theme.feedback, haptics: { ...theme.feedback.haptics, correct: 'none' as const } };
    const { haptics, run, ctx } = setup({ feedback });
    run({ type: 'feedback', kind: 'right' }, ctx);
    expect(haptics.played).toEqual([]);
  });

  it('sound plays only with sound_on, at the theme volume, never for a wrong answer', () => {
    const off = setup();
    off.run({ type: 'feedback', kind: 'right' }, off.ctx);
    expect(off.sound.played).toEqual([]);

    const on = setup({ soundOn: true });
    for (const kind of ['right', 'wrong', 'skipped', 'timed_out'] as const) on.run({ type: 'feedback', kind }, on.ctx);
    expect(on.sound.played).toEqual([
      { clip: 'correct', volume: theme.feedback.sound.volume },
      { clip: 'timeUp', volume: theme.feedback.sound.volume },
    ]);
  });

  it('time-up and correct follow the theme flags', () => {
    const feedback = { ...theme.feedback, sound: { ...theme.feedback.sound, onCorrect: false, onTimeUp: true } };
    const { sound, run, ctx } = setup({ soundOn: true, feedback });
    run({ type: 'feedback', kind: 'right' }, ctx);
    run({ type: 'feedback', kind: 'timed_out' }, ctx);
    expect(sound.played.map((p) => p.clip)).toEqual(['timeUp']);
  });

  it('scheduleWake goes to the single wake-up timer', () => {
    const { scheduleWake, run, ctx } = setup();
    run({ type: 'scheduleWake', atNow: 4200 }, ctx);
    expect(scheduleWake).toHaveBeenCalledWith(4200);
  });

  it('a failed write is caught and never throws into play', async () => {
    const { repos, run, ctx } = setup();
    repos.attempts.insert.mockRejectedValueOnce(new AppError('DB_WRITE_FULL'));
    repos.games.complete.mockRejectedValueOnce(new Error('boom'));
    expect(() => run({ type: 'persistAttempt', attempt: ATTEMPT }, ctx)).not.toThrow();
    expect(() => run({ type: 'finishGame', summary: SUMMARY }, ctx)).not.toThrow();
    await Promise.resolve();
  });

  it('a throwing adapter is contained', () => {
    const { run, ctx } = setup();
    const bad = { ...ctx, start: { ...ctx.start, sensory: null as unknown as SessionSensory } };
    expect(() => run({ type: 'feedback', kind: 'right' }, bad)).not.toThrow();
  });
});
