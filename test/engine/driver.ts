// Engine test harness (PLAN §6.4, §14.2): timestamped event scripts on the fake clock, and a
// driver that plays a game like the session store's effect runner would (honouring
// scheduleWake with an optional lateness) while recording every event it sends, so any driven
// game is also a replayable script.
import { createGame, defaultDeps, step } from '@/engine/game/step';
import { view } from '@/engine/game/selectors';
import type {
  AttemptRecord,
  Digit,
  Effect,
  EngineDeps,
  EngineEvent,
  GameConfig,
  GameState,
  GameSummary,
  GameView,
  Phase,
} from '@/engine/game/types';
import type { NpcModel, NpcSample } from '@/engine/ports';

import { FakeClock, FakeWallClock } from '../fakes/clock';
import { ScriptedNpcModel } from '../fakes/npc';

/** One scripted event: `at` is monotonic ms; `wall` is wall-clock ms for PAUSE, RESUME, END. */
export type ScriptEvent =
  | { readonly at: number; readonly type: 'START' | 'BACKSPACE' | 'SUBMIT' | 'SKIP' | 'CONTINUE' | 'WAKE' }
  | { readonly at: number; readonly type: 'DIGIT'; readonly digit: Digit }
  | { readonly at: number; readonly type: 'PAUSE' | 'RESUME' | 'END'; readonly wall: number };

export interface GameScript {
  readonly config: GameConfig;
  readonly seed: number;
  readonly gameId?: number;
  readonly holdMs?: number;
  /** Scripted NPC samples (Versus); without them a Versus script plays the real NPC. */
  readonly npc?: readonly NpcSample[];
  readonly events: readonly ScriptEvent[];
}

export const STATS = { startedAt: Date.UTC(2026, 11, 7, 9, 0, 0), byOp: {} } as const;
export const DEFAULT_HOLD_MS = 1200;

export function toEvent(e: ScriptEvent): EngineEvent {
  switch (e.type) {
    case 'DIGIT':
      return { type: 'DIGIT', digit: e.digit, now: e.at };
    case 'PAUSE':
    case 'RESUME':
    case 'END':
      return { type: e.type, now: e.at, wallNow: e.wall };
    default:
      return { type: e.type, now: e.at };
  }
}

export function newGame(config: GameConfig, seed = 1, holdMs = DEFAULT_HOLD_MS, gameId = 7): GameState {
  return createGame(config, { gameId, seed }, STATS, 0, { wrongAnswerHoldMs: holdMs });
}

export interface RunResult {
  readonly state: GameState;
  readonly effects: Effect[];
  /** State after each event, for step-by-step checks. */
  readonly states: GameState[];
}

/** Replays a script from scratch. `roundTrip` serialises the state between every step. */
export function runScript(script: GameScript, opts: { deps?: EngineDeps; roundTrip?: boolean } = {}): RunResult {
  // A script without NPC samples plays the engine's default (the real log-normal NPC, §5.3).
  const deps = opts.deps ?? (script.npc ? { npc: new ScriptedNpcModel(script.npc) } : defaultDeps);
  let state = newGame(script.config, script.seed, script.holdMs ?? DEFAULT_HOLD_MS, script.gameId ?? 7);
  const effects: Effect[] = [];
  const states: GameState[] = [];
  for (const e of script.events) {
    if (opts.roundTrip) state = JSON.parse(JSON.stringify(state)) as GameState;
    const r = step(state, toEvent(e), deps);
    state = r.state;
    effects.push(...r.effects);
    states.push(state);
  }
  return { state, effects, states };
}

export const attemptsOf = (fx: readonly Effect[]): AttemptRecord[] =>
  fx.flatMap((e) => (e.type === 'persistAttempt' ? [e.attempt] : []));
export const summaryOf = (fx: readonly Effect[]): GameSummary | undefined =>
  fx.flatMap((e) => (e.type === 'finishGame' ? [e.summary] : []))[0];

export interface DriverOptions {
  seed?: number;
  holdMs?: number;
  npc?: NpcModel | readonly NpcSample[];
  /** How late each wake-up fires (the effect runner's timer lateness). */
  wakeLatencyMs?: number;
  /** Start of the wall clock. */
  wallStart?: number;
}

/** Plays a game on the fake clock and records it as a script. */
export class Driver {
  readonly clock = new FakeClock();
  readonly wall: FakeWallClock;
  readonly script: { config: GameConfig; seed: number; holdMs: number; npc?: readonly NpcSample[]; events: ScriptEvent[] };
  readonly deps: EngineDeps;
  readonly effects: Effect[] = [];
  state: GameState;
  wakeAt: number | null = null;
  private readonly latency: number;

  constructor(config: GameConfig, o: DriverOptions = {}) {
    const seed = o.seed ?? 1;
    const holdMs = o.holdMs ?? DEFAULT_HOLD_MS;
    const samples = Array.isArray(o.npc) ? (o.npc as readonly NpcSample[]) : undefined;
    const model: NpcModel =
      o.npc === undefined ? new ScriptedNpcModel([{ timeMs: 4000, outcome: 'right' }]) : samples ? new ScriptedNpcModel(samples) : (o.npc as NpcModel);
    this.deps = { npc: model };
    this.latency = o.wakeLatencyMs ?? 0;
    this.wall = new FakeWallClock(o.wallStart ?? 1_000_000);
    this.script = { config, seed, holdMs, npc: samples, events: [] };
    this.state = newGame(config, seed, holdMs);
  }

  get now(): number {
    return this.clock.now();
  }

  /** The current phase, unnarrowed (a method call, so TypeScript re-reads it after each action). */
  phase(): Phase {
    return this.state.phase;
  }

  get view(): GameView {
    return view(this.state, this.clock.now());
  }

  get attempts(): AttemptRecord[] {
    return attemptsOf(this.effects);
  }

  get summary(): GameSummary | undefined {
    return summaryOf(this.effects);
  }

  /** Sends one event at the current time and returns its effects. */
  send(e: { type: ScriptEvent['type']; digit?: Digit }): readonly Effect[] {
    const at = this.clock.now();
    const se: ScriptEvent =
      e.type === 'DIGIT'
        ? { at, type: 'DIGIT', digit: e.digit as Digit }
        : e.type === 'PAUSE' || e.type === 'RESUME' || e.type === 'END'
          ? { at, type: e.type, wall: this.wall.now() }
          : { at, type: e.type };
    this.script.events.push(se);
    const r = step(this.state, toEvent(se), this.deps);
    this.state = r.state;
    this.effects.push(...r.effects);
    const wakes = r.effects.filter((x) => x.type === 'scheduleWake');
    // Like the effect runner: the latest scheduleWake replaces the timer; no wake clears it.
    this.wakeAt = wakes.length > 0 ? (wakes[wakes.length - 1] as { atNow: number }).atNow : null;
    return r.effects;
  }

  /** Advances the clock by `ms`, firing each scheduled wake-up (plus lateness) on the way. */
  advance(ms: number): this {
    const target = this.clock.now() + ms;
    while (this.wakeAt !== null && this.wakeAt + this.latency <= target) {
      this.clock.set(Math.max(this.clock.now(), this.wakeAt + this.latency));
      this.send({ type: 'WAKE' });
    }
    this.clock.set(target);
    this.wall.advance(ms);
    return this;
  }

  /** Advances the clock without firing any wake-up (a timer that never came). */
  sleep(ms: number): this {
    this.clock.advance(ms);
    this.wall.advance(ms);
    return this;
  }

  start(): this {
    this.send({ type: 'START' });
    return this;
  }

  /** Types `n` digit by digit (no time passes between keys). */
  type(n: number): this {
    for (const ch of String(n)) this.send({ type: 'DIGIT', digit: Number(ch) as Digit });
    return this;
  }

  /** Answers the problem on screen, right or wrong, after `thinkMs`. */
  answer(correct = true, thinkMs = 0): this {
    if (thinkMs > 0) this.advance(thinkMs);
    const p = this.state.problem;
    if (this.state.phase !== 'answering' || p === null) throw new Error('no problem on screen');
    const a = p.fact.answer;
    this.type(correct ? a : a === 0 ? 1 : a - 1);
    this.send({ type: 'SUBMIT' });
    return this;
  }

  skip(thinkMs = 0): this {
    if (thinkMs > 0) this.advance(thinkMs);
    this.send({ type: 'SKIP' });
    return this;
  }

  pause(): this {
    this.send({ type: 'PAUSE' });
    return this;
  }

  resume(): this {
    this.send({ type: 'RESUME' });
    return this;
  }

  end(): this {
    this.send({ type: 'END' });
    return this;
  }

  /** Waits out the 3-2-1 (and any feedback) until a problem shows or the game ends. */
  untilAnswering(): this {
    let guard = 0;
    while (this.state.phase !== 'answering' && this.state.phase !== 'finished' && this.state.phase !== 'abandoned') {
      if (this.wakeAt === null || guard++ > 100) throw new Error(`stuck in ${this.state.phase}`);
      this.advance(Math.max(0, this.wakeAt + this.latency - this.clock.now()));
    }
    return this;
  }
}
