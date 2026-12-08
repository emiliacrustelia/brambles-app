// Replay fixtures (PLAN §6.4, §14.2 Replay). Each recorder plays a game through the Driver on
// the fake clock and returns the recorded script. The committed `<name>.script.json` and
// `<name>.final.json` files are the recording and its golden final state; replay.test.ts
// replays the script and compares the final state byte for byte.
//
// Regenerate (only after an intended rules change, with a review of the diff):
//   UPDATE_REPLAY_FIXTURES=1 npx jest --selectProjects engine replay
import type { GameConfig } from '@/engine/game/types';
import { lognormalNpc } from '@/engine/npc/npc';

import { Driver, type GameScript } from '../driver';

function finishByIdling(d: Driver): void {
  let guard = 0;
  while (d.state.phase !== 'finished' && d.state.phase !== 'abandoned' && guard++ < 5000) {
    d.advance(Math.max(0, (d.wakeAt as number) + 13 - d.now));
  }
}

/** Sprint 3 min, + and ×: mixed answers, keypad edits, a pause, late wakes, to the end. */
function sprintMixed(): GameScript {
  const config: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add', 'mul'] };
  const d = new Driver(config, { seed: 20261207, holdMs: 1300, wakeLatencyMs: 13 }).start().untilAnswering();
  let i = 0;
  while (d.state.phase === 'answering' && (d.view.gameRemainingMs as number) > 4000) {
    const think = 900 + ((i * 577) % 2600);
    if (i % 7 === 3) {
      d.advance(think / 2).type(9);
      d.send({ type: 'BACKSPACE' });
      d.answer(true, think / 2);
    } else if (i % 5 === 4) d.skip(think);
    else d.answer(i % 4 !== 1, think);
    if (i === 20) d.advance(200).pause().advance(42_000).resume();
    if (i % 6 === 2 && d.phase() === 'feedback' && d.state.feedback?.outcome !== 'right') {
      d.advance(600).send({ type: 'CONTINUE' });
    }
    d.untilAnswering();
    i++;
  }
  d.type(1);
  finishByIdling(d);
  return d.script;
}

/** Countdown 4 s, − and ÷: timeouts with partial entries, skips, a pause in feedback. */
function countdownMixed(): GameScript {
  const config: GameConfig = { mode: 'countdown', perProblemSec: 4, focus: 'off', ops: ['sub', 'div'] };
  const d = new Driver(config, { seed: 4242, holdMs: 1200 }).start().untilAnswering();
  for (let i = 0; i < 20 && d.state.phase === 'answering'; i++) {
    if (i % 5 === 0) d.advance(1000).type(7); // then times out
    else if (i % 5 === 1) d.skip(1500);
    else d.answer(i % 3 !== 0, 1200 + i * 50);
    if (i === 9 && d.phase() === 'feedback') d.advance(100).pause().advance(8000).resume();
    if (d.phase() !== 'answering') d.untilAnswering();
  }
  finishByIdling(d);
  return d.script;
}

/** Versus with a scripted NPC: the child races, pauses once, the NPC keeps its own clock. */
function versusScripted(): GameScript {
  const config: GameConfig = { mode: 'versus', npc: { preset: 'medium' }, focus: 'off', ops: ['add', 'sub', 'mul', 'div'] };
  const npc = [
    { timeMs: 3100, outcome: 'right' as const },
    { timeMs: 4700, outcome: 'right' as const },
    { timeMs: 2300, outcome: 'wrong' as const },
    { timeMs: 5200, outcome: 'right' as const },
    { timeMs: 3900, outcome: 'skipped' as const },
    { timeMs: 4100, outcome: 'right' as const },
  ];
  const d = new Driver(config, { seed: 99, holdMs: 1250, npc }).start().untilAnswering();
  let i = 0;
  while (d.state.phase === 'answering' && (d.view.gameRemainingMs as number) > 5000) {
    d.answer(i % 6 !== 5, 2200 + ((i * 331) % 1900));
    if (i === 30) d.advance(300).pause().advance(15_000).resume();
    d.untilAnswering();
    i++;
  }
  finishByIdling(d);
  return d.script;
}

/** Versus against the real log-normal NPC (hard): skips, a pause in feedback, late wakes. */
function versusLognormal(): GameScript {
  const config: GameConfig = { mode: 'versus', npc: { preset: 'hard' }, focus: 'off', ops: ['mul', 'div'] };
  const d = new Driver(config, { seed: 31337, holdMs: 1400, npc: lognormalNpc, wakeLatencyMs: 9 }).start().untilAnswering();
  let i = 0;
  while (d.state.phase === 'answering' && (d.view.gameRemainingMs as number) > 6000) {
    if (i % 9 === 4) d.skip(2600);
    else d.answer(i % 5 !== 2, 1500 + ((i * 487) % 2400));
    if (i === 12 && d.phase() === 'feedback') d.advance(200).pause().advance(25_000).resume();
    d.untilAnswering();
    i++;
  }
  finishByIdling(d);
  return d.script;
}

/** Sprint abandoned on the pause cap after two pauses. */
function abandonedPauseCap(): GameScript {
  const config: GameConfig = { mode: 'sprint', durationSec: 300, focus: 'off', ops: ['div'] };
  const d = new Driver(config, { seed: 7, holdMs: 1500 }).start().untilAnswering();
  d.answer(true, 2000).untilAnswering();
  d.pause().advance(400_000).resume().untilAnswering();
  d.answer(false, 3000);
  d.pause().advance(200_001).resume();
  return d.script;
}

export const RECORDERS: Readonly<Record<string, () => GameScript>> = {
  'sprint-mixed': sprintMixed,
  'countdown-mixed': countdownMixed,
  'versus-scripted': versusScripted,
  'versus-lognormal': versusLognormal,
  'abandoned-pause-cap': abandonedPauseCap,
};
