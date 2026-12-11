// Reducer basics (§2.1, §2.7): lifecycle, keypad entry, scoring, attempt records, effects.
import { AppError } from '@/errors/codes';

import { Driver, STATS, newGame, runScript } from '../../../test/engine/driver';
import { bagSelector } from '../bag';
import { factId } from '../facts';
import { lognormalNpc, npcParams, sampleNpcProblem } from '../npc/npc';
import { seedStream } from '../rng';
import { createGame, defaultDeps, step } from './step';
import type { GameConfig } from './types';

const sprint: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul'] };
const countdown: GameConfig = { mode: 'countdown', perProblemSec: 5, focus: 'off', ops: ['add', 'sub'] };

describe('createGame', () => {
  it('builds a Ready game as plain serialisable data', () => {
    const s = newGame(sprint, 42);
    expect(s.phase).toBe('ready');
    expect(s.rulesVersion).toBe(1);
    expect(s.seed).toBe(42);
    expect(s.gameId).toBe(7);
    expect(s.startedAt).toBe(STATS.startedAt);
    expect(s.selector.kind).toBe('bag');
    expect(s.npc).toBeNull();
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it('seeds the bag from the child stream of the game seed (§3.2)', () => {
    const s = newGame(sprint, 42);
    const expected = bagSelector.init({ config: sprint, stats: STATS, rng: seedStream(42, 'child') });
    expect(s.selector.state).toEqual(expected.state);
    expect(s.childRng).toEqual(expected.rng);
  });

  it('rejects an invalid config or seed with a typed error only', () => {
    const bad = { ...sprint, durationSec: 200 };
    expect(() => createGame(bad, { gameId: 1, seed: 1 }, STATS, 0, { wrongAnswerHoldMs: 1200 })).toThrow(AppError);
    expect(() => createGame(sprint, { gameId: 1, seed: 1.5 }, STATS, 0, { wrongAnswerHoldMs: 1200 })).toThrow(AppError);
  });

  it('uses the bag on Off and the adaptive selector on Gentle and Strong (A25)', () => {
    expect(newGame({ ...sprint, focus: 'off' }).selector.kind).toBe('bag');
    expect(newGame({ ...sprint, focus: 'gentle' }).selector.kind).toBe('adaptive');
    expect(newGame({ ...sprint, focus: 'strong' }).selector.kind).toBe('adaptive');
  });
});

describe('lifecycle (§2.7)', () => {
  it('Ready → Countdown (3 s, not game time) → Answering', () => {
    const d = new Driver(sprint);
    const fx = d.send({ type: 'START' });
    expect(d.state.phase).toBe('countdown');
    expect(fx).toEqual([{ type: 'scheduleWake', atNow: 3000 }]);
    expect(d.view.countdownRemainingMs).toBe(3000);
    d.advance(2999);
    expect(d.state.phase).toBe('countdown');
    d.advance(1);
    expect(d.state.phase).toBe('answering');
    expect(d.state.problem?.shownAtNow).toBe(3000);
    expect(d.state.problem?.shownAtGameMs).toBe(0);
    expect(d.state.problem?.afterCountdown).toBe(true);
    expect(d.state.problem?.seq).toBe(1);
    expect(d.state.gameMsBefore).toBe(0);
  });

  it('ignores events that do not apply in the current phase', () => {
    const s = newGame(sprint);
    for (const ev of [
      { type: 'DIGIT', digit: 1, now: 0 },
      { type: 'SUBMIT', now: 0 },
      { type: 'SKIP', now: 0 },
      { type: 'BACKSPACE', now: 0 },
      { type: 'CONTINUE', now: 0 },
      { type: 'WAKE', now: 0 },
      { type: 'PAUSE', now: 0, wallNow: 0 },
      { type: 'RESUME', now: 0, wallNow: 0 },
    ] as const) {
      const r = step(s, ev);
      expect(r.state).toBe(s);
      expect(r.effects).toEqual([]);
    }
    const d = new Driver(sprint).start();
    const before = d.state;
    d.send({ type: 'START' });
    d.send({ type: 'DIGIT', digit: 3 });
    expect(d.state).toBe(before);
  });

  it('END abandons with reason user from any live phase, without persisting the problem', () => {
    for (const reach of ['ready', 'countdown', 'answering', 'feedback'] as const) {
      const d = new Driver(sprint);
      if (reach !== 'ready') d.start();
      if (reach === 'answering' || reach === 'feedback') d.untilAnswering().advance(1500);
      if (reach === 'feedback') d.answer(true);
      expect(d.state.phase).toBe(reach);
      const fx = d.send({ type: 'END' });
      expect(d.state.phase).toBe('abandoned');
      expect(d.state.abandonReason).toBe('user');
      expect(fx).toEqual([{ type: 'abandonGame', reason: 'user' }]);
      expect(d.attempts.length).toBe(reach === 'feedback' ? 1 : 0);
      if (reach === 'answering') expect(d.state.gameMsBefore).toBe(1500);
    }
  });

  it('a finished or abandoned game ignores every event', () => {
    const d = new Driver(sprint).start().end();
    const s = d.state;
    for (const t of ['START', 'WAKE', 'RESUME', 'END', 'PAUSE'] as const) {
      expect(d.send({ type: t })).toEqual([]);
      expect(d.state).toBe(s);
    }
  });

  it('Versus without injected deps plays the real log-normal NPC (§5.3), calibrated at START', () => {
    const s = newGame({ mode: 'versus', npc: { preset: 'easy' }, focus: 'off', ops: ['add'] });
    expect(defaultDeps.npc).toBe(lognormalNpc);
    const started = step(s, { type: 'START', now: 0 }).state;
    expect(started.npc?.params).toEqual(npcParams({ preset: 'easy' }));
    expect(started.npc?.k).toBe(1);
    expect(started.npc?.nextAt).toBe(sampleNpcProblem(npcParams({ preset: 'easy' }), seedStream(1, 'npc')).sample.timeMs);
  });
});

describe('keypad entry (§2.1, §14.2)', () => {
  const answering = () => new Driver(sprint).start().untilAnswering();

  it('holds at most 3 digits', () => {
    const d = answering();
    d.type(123);
    d.send({ type: 'DIGIT', digit: 4 });
    expect(d.state.entry).toBe('123');
    expect(d.state.problem?.keyPresses).toBe(3);
  });

  it('replaces a leading 0 with the next digit', () => {
    const d = answering();
    d.send({ type: 'DIGIT', digit: 0 });
    expect(d.state.entry).toBe('0');
    d.send({ type: 'DIGIT', digit: 0 });
    expect(d.state.entry).toBe('0');
    d.send({ type: 'DIGIT', digit: 7 });
    expect(d.state.entry).toBe('7');
    d.send({ type: 'DIGIT', digit: 0 });
    expect(d.state.entry).toBe('70');
  });

  it('backspace on empty is a no-op; backspace removes the last digit', () => {
    const d = answering();
    const s = d.state;
    d.send({ type: 'BACKSPACE' });
    expect(d.state).toBe(s);
    d.type(45);
    d.send({ type: 'BACKSPACE' });
    expect(d.state.entry).toBe('4');
    expect(d.state.problem?.keyPresses).toBe(3);
  });

  it('✓ is ignored while the entry is empty', () => {
    const d = answering();
    const s = d.state;
    expect(d.view.canSubmit).toBe(false);
    const fx = d.send({ type: 'SUBMIT' });
    expect(d.state).toBe(s);
    expect(fx.filter((e) => e.type !== 'scheduleWake')).toEqual([]);
  });

  it('a lone 0 can be submitted as the answer 0', () => {
    // Find a seed whose first problem has answer 0, then answer it with a single 0.
    for (let seed = 1; seed < 500; seed++) {
      const d = new Driver({ ...sprint, ops: ['mul'] }, { seed }).start().untilAnswering();
      if (d.state.problem?.fact.answer !== 0) continue;
      d.send({ type: 'DIGIT', digit: 0 });
      d.send({ type: 'SUBMIT' });
      expect(d.attempts[0].outcome).toBe('right');
      expect(d.attempts[0].givenAnswer).toBe(0);
      return;
    }
    throw new Error('no seed found');
  });
});

describe('outcomes, feedback and attempt records (§2.1, A4, A5, A30)', () => {
  it('right: +3, 400 ms feedback, full attempt record', () => {
    const d = new Driver(sprint, { holdMs: 1300 }).start().untilAnswering();
    const p = d.state.problem!;
    d.advance(800);
    d.type(p.fact.answer);
    d.advance(450);
    d.send({ type: 'BACKSPACE' });
    d.type(p.fact.answer % 10);
    const fx = d.send({ type: 'SUBMIT' });
    const presses = String(p.fact.answer).length + 2 + 1;
    expect(fx).toEqual([
      {
        type: 'persistAttempt',
        attempt: {
          seq: 1,
          op: 'mul',
          factRow: p.fact.row,
          factCol: p.fact.col,
          leftOperand: p.fact.left,
          rightOperand: p.fact.right,
          correctAnswer: p.fact.answer,
          givenAnswer: p.fact.answer,
          outcome: 'right',
          points: 3,
          shownAtMs: 0,
          responseMs: 1250,
          firstKeyMs: 800,
          keyPresses: presses,
          afterCountdown: true,
          pick: 'bag',
        },
      },
      { type: 'feedback', kind: 'right' },
      { type: 'scheduleWake', atNow: 3000 + 1250 + 400 },
    ]);
    expect(d.state.phase).toBe('feedback');
    expect(d.state.score).toBe(3);
    expect(d.view.feedback).toEqual({ outcome: 'right', points: 3, correctAnswer: p.fact.answer, givenAnswer: p.fact.answer, canContinue: false });
    // The next pick is made when feedback starts (§4.8).
    expect(d.state.nextPick).not.toBeNull();
    d.advance(400);
    expect(d.state.phase).toBe('answering');
    expect(d.state.problem?.seq).toBe(2);
    expect(d.state.problem?.afterCountdown).toBe(false);
    expect(d.state.problem?.shownAtGameMs).toBe(1250);
  });

  it('wrong: −1 and the theme hold; skipped: 0 with no key presses and null firstKeyMs', () => {
    const d = new Driver(sprint, { holdMs: 1500 }).start().untilAnswering();
    d.answer(false, 2000);
    const a = d.attempts[0];
    expect(a.outcome).toBe('wrong');
    expect(a.points).toBe(-1);
    expect(a.givenAnswer).not.toBe(a.correctAnswer);
    expect(d.state.feedback?.endsAtNow).toBe(d.now + 1500);
    d.advance(1500).skip(700);
    const b = d.attempts[1];
    expect(b).toMatchObject({ outcome: 'skipped', points: 0, givenAnswer: null, firstKeyMs: null, keyPresses: 0, responseMs: 700, shownAtMs: 2000 });
    expect(d.state.score).toBe(-1);
    expect(d.view.feedback?.correctAnswer).toBe(b.correctAnswer);
    expect(d.state.skipped).toBe(1);
  });

  it('CONTINUE ends feedback only after 0.5 s', () => {
    const d = new Driver(sprint, { holdMs: 1200 }).start().untilAnswering();
    d.answer(false, 1000);
    d.advance(499);
    const s = d.state;
    expect(d.view.feedback?.canContinue).toBe(false);
    d.send({ type: 'CONTINUE' });
    expect(d.state).toBe(s);
    d.advance(1);
    expect(d.view.feedback?.canContinue).toBe(true);
    d.send({ type: 'CONTINUE' });
    expect(d.state.phase).toBe('answering');
    expect(d.state.problem?.shownAtNow).toBe(d.now);
  });

  it('every effect list ends with a scheduleWake for the earliest deadline while play is live', () => {
    const d = new Driver(sprint).start().untilAnswering();
    const fx = d.send({ type: 'DIGIT', digit: 1 });
    expect(fx).toEqual([{ type: 'scheduleWake', atNow: 3000 + 180_000 }]);
  });

  it('a fact picked by the bag is the fact shown', () => {
    const d = new Driver(sprint).start().untilAnswering();
    d.answer(true, 500);
    const next = d.state.nextPick!;
    d.advance(400);
    expect(factId(d.state.problem!.fact)).toBe(next.fact);
  });
});

describe('scripts', () => {
  it('a hand-written script plays as expected', () => {
    // Countdown 5 s: problem 1 shown at 3000, times out at 8000; problem 2 shown at 9200.
    const r = runScript({
      config: countdown,
      seed: 3,
      events: [
        { at: 0, type: 'START' },
        { at: 4000, type: 'DIGIT', digit: 5 },
        { at: 9000, type: 'WAKE' },
        { at: 9200, type: 'WAKE' },
        { at: 10_000, type: 'SKIP' },
      ],
    });
    expect(r.states.map((s) => s.phase)).toEqual(['countdown', 'answering', 'feedback', 'answering', 'feedback']);
    expect(r.effects.filter((e) => e.type === 'persistAttempt').map((e) => (e.type === 'persistAttempt' ? e.attempt.outcome : null))).toEqual([
      'timed_out',
      'skipped',
    ]);
  });
});
