// Properties of `step` over random event scripts (fast-check): invariants that hold after every
// event in every mode, and determinism.
import * as fc from 'fast-check';

import { type GameScript, type ScriptEvent, attemptsOf, newGame, runScript, toEvent } from '../../../test/engine/driver';
import { ScriptedNpcModel } from '../../../test/fakes/npc';
import { ALL_SUBSETS } from '../../../test/engine/subsets';
import { COUNTDOWN_PROBLEMS, PAUSE_CAP_MS, gameTotalMs, problemLimitMs } from './rules';
import { defaultDeps, step } from './step';
import type { Digit, Effect, GameConfig, GameState } from './types';

const configArb: fc.Arbitrary<GameConfig> = fc.oneof(
  fc.record({
    mode: fc.constant('sprint' as const),
    durationSec: fc.constant(180),
    focus: fc.constant('off' as const),
    ops: fc.constantFrom(...ALL_SUBSETS),
  }),
  fc.record({
    mode: fc.constant('countdown' as const),
    perProblemSec: fc.integer({ min: 2, max: 20 }),
    focus: fc.constant('off' as const),
    ops: fc.constantFrom(...ALL_SUBSETS),
  }),
  fc.record({
    mode: fc.constant('versus' as const),
    npc: fc.oneof(
      fc.constantFrom({ preset: 'easy' as const }, { preset: 'medium' as const }, { preset: 'hard' as const }),
      fc.record({
        preset: fc.constant('custom' as const),
        accuracyPct: fc.integer({ min: 0, max: 20 }).map((n) => n * 5),
        skipPct: fc.integer({ min: 0, max: 20 }).map((n) => n * 5),
        avgSec: fc.integer({ min: 2, max: 20 }).map((n) => n / 2),
      }),
    ),
    focus: fc.constant('off' as const),
    ops: fc.constantFrom(...ALL_SUBSETS),
  }),
) as fc.Arbitrary<GameConfig>;

type Kind = ScriptEvent['type'];
const kindArb = fc.constantFrom<Kind>(
  'DIGIT', 'DIGIT', 'DIGIT', 'DIGIT', 'SUBMIT', 'SUBMIT', 'SKIP', 'BACKSPACE', 'CONTINUE', 'WAKE', 'WAKE', 'PAUSE', 'RESUME', 'RESUME', 'START', 'END',
);

const scriptArb: fc.Arbitrary<GameScript> = fc
  .record({
    config: configArb,
    seed: fc.integer({ min: 0, max: 2 ** 32 - 1 }),
    holdMs: fc.integer({ min: 1200, max: 1500 }),
    // Half the Versus scripts play a scripted NPC, half the real log-normal one (no samples).
    npc: fc.option(
      fc.array(
        fc.record({ timeMs: fc.integer({ min: 500, max: 15_000 }), outcome: fc.constantFrom('right' as const, 'wrong' as const, 'skipped' as const) }),
        { minLength: 1, maxLength: 8 },
      ),
      { nil: undefined, freq: 2 },
    ),
    steps: fc.array(
      fc.record({ dt: fc.oneof(fc.integer({ min: 0, max: 3000 }), fc.integer({ min: 0, max: 200_000 })), kind: kindArb, digit: fc.integer({ min: 0, max: 9 }), wallDt: fc.integer({ min: -5000, max: 400_000 }) }),
      { maxLength: 120 },
    ),
  })
  .map(({ config, seed, holdMs, npc, steps }) => {
    let at = 0;
    let wall = 1_000_000;
    const events: ScriptEvent[] = [{ at: 0, type: 'START' }];
    for (const s of steps) {
      at += s.dt;
      wall += s.wallDt;
      if (s.kind === 'DIGIT') events.push({ at, type: 'DIGIT', digit: s.digit as Digit });
      else if (s.kind === 'PAUSE' || s.kind === 'RESUME' || s.kind === 'END') events.push({ at, type: s.kind, wall });
      else events.push({ at, type: s.kind });
    }
    return { config, seed, holdMs, npc, events };
  });

function checkState(s: GameState): void {
  expect(s.score).toBe(3 * s.right - s.wrong);
  expect(s.seq).toBe(s.right + s.wrong + s.skipped + s.timedOut);
  expect(/^(0|[1-9][0-9]{0,2})?$/.test(s.entry)).toBe(true);
  expect(s.segmentStartNow !== null).toBe(s.phase === 'answering');
  expect(s.problem !== null).toBe(s.phase === 'answering' || s.phase === 'feedback');
  expect(s.feedback !== null).toBe(s.phase === 'feedback');
  expect(s.countdownEndsAtNow !== null).toBe(s.phase === 'countdown');
  expect(s.pauseStartedWall !== null).toBe(s.phase === 'paused');
  if (s.nextPick !== null) expect(s.phase).toBe('feedback');
  if (s.phase !== 'answering') expect(s.entry).toBe('');
  const total = gameTotalMs(s.config);
  if (total !== null) expect(s.gameMsBefore).toBeLessThanOrEqual(total);
  if (s.config.mode === 'countdown') expect(s.seq).toBeLessThanOrEqual(COUNTDOWN_PROBLEMS);
  if (s.phase !== 'abandoned') expect(s.pausedWallMs).toBeLessThanOrEqual(PAUSE_CAP_MS);
  if (s.npc !== null) {
    expect(s.npc.score).toBe(3 * s.npc.right - s.npc.wrong);
    expect(s.npc.k).toBe(s.npc.right + s.npc.wrong + s.npc.skipped + 1);
    if (total !== null && s.phase === 'answering') expect(s.npc.nextAt).toBeGreaterThan(s.gameMsBefore);
  }
}

function checkEffects(script: GameScript, effects: readonly Effect[], final: GameState): void {
  const attempts = attemptsOf(effects);
  expect(attempts.map((a) => a.seq)).toEqual(attempts.map((_, i) => i + 1));
  expect(attempts.reduce((n, a) => n + a.points, 0)).toBe(final.score);
  const limit = problemLimitMs(script.config);
  for (let i = 0; i < attempts.length; i++) {
    const a = attempts[i];
    expect(a.responseMs).toBeGreaterThanOrEqual(0);
    if (limit !== null) expect(a.responseMs).toBeLessThanOrEqual(limit);
    if (a.outcome === 'timed_out') expect(a.responseMs).toBe(limit);
    if (a.firstKeyMs !== null) expect(a.firstKeyMs).toBeLessThanOrEqual(a.responseMs);
    if (i > 0) expect(`${a.op}:${a.factRow}:${a.factCol}`).not.toBe(`${attempts[i - 1].op}:${attempts[i - 1].factRow}:${attempts[i - 1].factCol}`);
    if (i > 0) expect(a.shownAtMs).toBeGreaterThanOrEqual(attempts[i - 1].shownAtMs + attempts[i - 1].responseMs);
  }
  const ends = effects.filter((e) => e.type === 'finishGame' || e.type === 'abandonGame');
  expect(ends.length).toBe(final.phase === 'finished' || final.phase === 'abandoned' ? 1 : 0);
  if (final.phase === 'finished') expect(ends[0].type).toBe('finishGame');
}

describe('step over random scripts', () => {
  it('keeps every invariant after every event, and replays identically (also through JSON)', () => {
    const seen = { attempts3: 0, finished: 0, abandoned: 0, paused: 0, versusNpc: 0 };
    fc.assert(
      fc.property(scriptArb, (script) => {
        const a = runScript(script);
        if (attemptsOf(a.effects).length >= 3) seen.attempts3++;
        if (a.state.phase === 'finished') seen.finished++;
        if (a.state.phase === 'abandoned') seen.abandoned++;
        if (a.states.some((x) => x.phase === 'paused')) seen.paused++;
        if ((a.state.npc?.k ?? 0) > 3) seen.versusNpc++;
        a.states.forEach(checkState);
        checkEffects(script, a.effects, a.state);
        const b = runScript(script, { roundTrip: true });
        expect(JSON.stringify(b.state)).toBe(JSON.stringify(a.state));
        expect(JSON.stringify(b.effects)).toBe(JSON.stringify(a.effects));
      }),
      { numRuns: 300 },
    );
    // The generator reaches the interesting parts of the state space.
    expect(seen).toEqual({
      attempts3: expect.any(Number),
      finished: expect.any(Number),
      abandoned: expect.any(Number),
      paused: expect.any(Number),
      versusNpc: expect.any(Number),
    });
    for (const n of Object.values(seen)) expect(n).toBeGreaterThan(10);
  });

  it('every scheduleWake points after the event that produced it (due deadlines were already processed)', () => {
    fc.assert(
      fc.property(scriptArb, (script) => {
        let state = newGame(script.config, script.seed, script.holdMs);
        const deps = script.npc ? { npc: new ScriptedNpcModel(script.npc) } : defaultDeps;
        for (const e of script.events) {
          const r = step(state, toEvent(e), deps);
          const wakes = r.effects.filter((x) => x.type === 'scheduleWake');
          expect(wakes.length).toBeLessThanOrEqual(1);
          for (const w of wakes) if (w.type === 'scheduleWake') expect(w.atNow).toBeGreaterThan(e.at);
          state = r.state;
        }
      }),
      { numRuns: 200 },
    );
  });
});
