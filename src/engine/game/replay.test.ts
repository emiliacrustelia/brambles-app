// Replay determinism (§6.4, §14.2 Replay): a recorded event script and seed reproduce the final
// state byte for byte, from the committed fixtures in test/engine/scripts/.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import * as fc from 'fast-check';

import { type GameScript, attemptsOf, runScript, summaryOf, toEvent } from '../../../test/engine/driver';
import { RECORDERS } from '../../../test/engine/scripts/record';
import { ScriptedNpcModel } from '../../../test/fakes/npc';
import { step } from './step';
import type { GameState } from './types';

const DIR = join(__dirname, '../../../test/engine/scripts');
const UPDATE = process.env.UPDATE_REPLAY_FIXTURES === '1';
const serialise = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;

describe.each(Object.keys(RECORDERS))('replay fixture %s', (name) => {
  const scriptPath = join(DIR, `${name}.script.json`);
  const finalPath = join(DIR, `${name}.final.json`);

  if (UPDATE) {
    const script = RECORDERS[name]();
    const { state, effects } = runScript(script);
    writeFileSync(scriptPath, serialise(script));
    writeFileSync(finalPath, serialise({ state, effects }));
  }

  it('fixture files exist', () => {
    expect(existsSync(scriptPath)).toBe(true);
    expect(existsSync(finalPath)).toBe(true);
  });

  const script = JSON.parse(readFileSync(scriptPath, 'utf8')) as GameScript;

  it('the recorder still produces the committed script', () => {
    expect(serialise(RECORDERS[name]())).toBe(readFileSync(scriptPath, 'utf8'));
  });

  it('replaying the script reproduces the final state and effects byte for byte', () => {
    const { state, effects } = runScript(script);
    expect(serialise({ state, effects })).toBe(readFileSync(finalPath, 'utf8'));
  });

  it('serialising the state between every step changes nothing (the state is plain data)', () => {
    const plain = runScript(script);
    const roundTripped = runScript(script, { roundTrip: true });
    expect(JSON.stringify(roundTripped.state)).toBe(JSON.stringify(plain.state));
    expect(JSON.stringify(roundTripped.effects)).toBe(JSON.stringify(plain.effects));
  });

  it('ends in a terminal phase with consistent records', () => {
    const { state, effects } = runScript(script);
    expect(['finished', 'abandoned']).toContain(state.phase);
    const attempts = attemptsOf(effects);
    expect(attempts.map((a) => a.seq)).toEqual(attempts.map((_, i) => i + 1));
    expect(attempts.reduce((n, a) => n + a.points, 0)).toBe(state.score);
    const summary = summaryOf(effects);
    if (state.phase === 'finished') expect(summary?.score).toBe(state.score);
    else expect(summary).toBeUndefined();
  });
});

describe('replay from any intermediate snapshot', () => {
  it('continuing from a serialised mid-game snapshot reaches the same final state (fast-check over cut points)', () => {
    const script = JSON.parse(readFileSync(join(DIR, 'sprint-mixed.script.json'), 'utf8')) as GameScript;
    const full = runScript(script);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: script.events.length - 1 }), (cut) => {
        const head = runScript({ ...script, events: script.events.slice(0, cut + 1) });
        let s = JSON.parse(JSON.stringify(head.state)) as GameState;
        const deps = { npc: new ScriptedNpcModel(script.npc ?? [{ timeMs: 4000, outcome: 'right' }]) };
        for (const e of script.events.slice(cut + 1)) s = step(s, toEvent(e), deps).state;
        expect(JSON.stringify(s)).toBe(JSON.stringify(full.state));
      }),
      { numRuns: 30 },
    );
  });
});
