// Countdown and Versus through the SessionStore over the real repositories (PLAN §2.3, §2.4, §5.4):
// Countdown scores exactly 20 problems, timeouts included, and finishes after the 20th feedback;
// the Versus NPC scores on game time with no child input and the game ends at 5:00 with its totals.
import { createPlayHarness, type PlayHarness } from '../../test/play/harness';
import { getTheme } from '@/theme/themes';

const HOLD = getTheme('sunnySquares').motion.wrongAnswerHoldMs;
let h: PlayHarness;

afterEach(() => {
  h.close();
  jest.useRealTimers();
});

const send = (type: 'START') => h.services.session.getState().send({ type, now: h.platform.clock.now() });
const settled = () => h.services.session.getState().settled();

describe('Countdown (§2.3)', () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    h = await createPlayHarness({ config: { mode: 'countdown', perProblemSec: 2, focus: 'off', ops: ['add', 'sub'] } });
  });

  it('scores exactly 20 problems, timeouts included, then finishes', async () => {
    const gameId = await h.start();
    send('START');
    h.advance(3000);
    for (let k = 1; k <= 20; k++) {
      expect(h.state().phase).toBe('answering');
      if (k <= 2) {
        h.answer(true);
        h.advance(400);
      } else if (k === 3) {
        h.skip();
        h.advance(HOLD);
      } else {
        h.advance(2000); // the per-problem limit L: timed out
        if (k < 20) expect(h.state().phase).toBe('feedback');
        h.advance(HOLD);
      }
    }
    expect(h.state().phase).toBe('finished');
    await settled();
    const rows = h.db.prepare('SELECT outcome, points FROM attempt WHERE game_id = ? ORDER BY seq').all(gameId) as { outcome: string; points: number }[];
    expect(rows).toHaveLength(20);
    expect(rows.filter((r) => r.outcome === 'timed_out')).toHaveLength(17);
    expect(h.db.prepare('SELECT status, score FROM game WHERE id = ?').get(gameId)).toEqual({ status: 'completed', score: 6 });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('a timeout discards a partial entry and plays the time-up haptic', async () => {
    await h.start();
    send('START');
    h.advance(3000);
    h.services.session.getState().send({ type: 'DIGIT', digit: 1, now: h.platform.clock.now() });
    h.advance(2000);
    expect(h.state().phase).toBe('feedback');
    expect(h.state().feedback?.outcome).toBe('timed_out');
    expect(h.state().entry).toBe('');
    expect(h.platform.haptics.played).toEqual([getTheme('sunnySquares').feedback.haptics.timeUp]);
  });
});

describe('Versus (§2.4, §5.4)', () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    h = await createPlayHarness({ config: { mode: 'versus', npc: { preset: 'hard' }, focus: 'off', ops: ['mul'] } });
  });

  it('the NPC scores while the child is idle, rests during a pause, and the game ends at 5:00', async () => {
    const gameId = await h.start();
    expect(h.state().npc).toBeNull(); // set up at START (CR2)
    send('START');
    h.advance(3000);
    const npc = () => h.state().npc!;
    h.advance(20_000); // no child input
    const afterIdle = npc().right + npc().wrong + npc().skipped;
    expect(afterIdle).toBeGreaterThan(0);
    expect(jest.getTimerCount()).toBe(1);

    const s = h.services.session.getState();
    s.send({ type: 'PAUSE', now: h.platform.clock.now(), wallNow: h.platform.wallClock.now() });
    const paused = npc().score;
    h.advance(60_000);
    expect(npc().score).toBe(paused);
    s.send({ type: 'RESUME', now: h.platform.clock.now(), wallNow: h.platform.wallClock.now() });
    h.advance(3000);

    h.advance(300_000);
    expect(h.state().phase).toBe('finished');
    await settled();
    const game = h.db.prepare('SELECT status, score, npc_score, versus_result FROM game WHERE id = ?').get(gameId) as {
      status: string;
      score: number;
      npc_score: number;
      versus_result: string;
    };
    expect(game).toMatchObject({ status: 'completed', score: 0, versus_result: 'loss' });
    expect(game.npc_score).toBe(npc().score);
    expect(game.npc_score).toBeGreaterThan(100); // hard ≈ 443 in 5:00 (§5.3); this child never answered
    expect(h.db.prepare('SELECT COUNT(*) AS n FROM attempt WHERE game_id = ?').get(gameId)).toEqual({ n: 0 });
  });

  it('NPC events never play haptics', async () => {
    await h.start();
    send('START');
    h.advance(3000);
    h.advance(60_000);
    expect(h.platform.haptics.played).toEqual([]);
  });
});
