// createGame and the pure play-loop reducer (PLAN §2.1–§2.7, §3.2, §5.4, §6.4, A4–A9).
//
// step(state, ev): first every deadline already due is processed in time order (deadlines.ts),
// then the event itself, then `scheduleWake` reports the earliest pending deadline. Events that do
// not apply in the current phase are ignored and return the same state object with no effects
// beyond the wake-up.
import { AppError } from '@/errors/codes';

import { validateConfig } from '../config';
import { factId } from '../facts';
import type { NpcModel } from '../ports';
import { seedStream } from '../rng';
import type { FactStatsSnapshot } from '../selector';
import { nextDeadline, processDue } from './deadlines';
import { CONTINUE_AFTER_MS, COUNTDOWN_MS, MAX_ENTRY_DIGITS, PAUSE_CAP_MS } from './rules';
import { abandon, continueOrFinish, scoreProblem, selectorFor, startNpc, voidFact } from './transitions';
import {
  RULES_VERSION,
  type CreateGame,
  type Effect,
  type EngineDeps,
  type EngineEvent,
  type GameConfig,
  type GameIds,
  type GameOptions,
  type GameState,
  type Step,
} from './types';

/**
 * Placeholder until step 04 lands the lognormal NPC (§5.3) in src/engine/npc/ and makes it the
 * default here. Until then a Versus game must be stepped with injected deps (tests pass
 * ScriptedNpcModel); without them it fails loudly rather than play an uncalibrated opponent.
 */
const npcNotYetAvailable: NpcModel = {
  calibrate() {
    throw new AppError('ASSERTION_FAILED');
  },
  sample() {
    throw new AppError('ASSERTION_FAILED');
  },
};

export const defaultDeps: EngineDeps = { npc: npcNotYetAvailable };

/**
 * A new game in Ready (§6.5). The config is re-validated (a bad config is a programming error
 * here: setup, cards and restore validate first). Practice focus Off uses the shuffle bag; until
 * the adaptive selector lands (inc2-01) Gentle and Strong use the bag too. The Versus NPC is
 * calibrated at START, where `step` has its deps; `npc` stays null until then.
 */
export const createGame: CreateGame = (
  config: GameConfig,
  ids: GameIds,
  stats: FactStatsSnapshot,
  _now: number,
  options: GameOptions,
): GameState => {
  const v = validateConfig(config);
  if (!v.ok || !Number.isInteger(ids.seed)) throw new AppError('ASSERTION_FAILED');
  const kind = 'bag' as const;
  const sel = selectorFor(kind).init({ config: v.config, stats, rng: seedStream(ids.seed, 'child') });
  return {
    rulesVersion: RULES_VERSION,
    config: v.config,
    gameId: ids.gameId,
    seed: ids.seed,
    options: { wrongAnswerHoldMs: options.wrongAnswerHoldMs },
    startedAt: stats.startedAt,
    phase: 'ready',
    pausedFrom: null,
    countdownEndsAtNow: null,
    entry: '',
    problem: null,
    feedback: null,
    nextPick: null,
    nextAfterCountdown: true,
    gameMsBefore: 0,
    segmentStartNow: null,
    seq: 0,
    score: 0,
    right: 0,
    wrong: 0,
    skipped: 0,
    timedOut: 0,
    pausedWallMs: 0,
    pauseStartedWall: null,
    abandonReason: null,
    childRng: sel.rng,
    selector: { kind, state: sel.state },
    npc: null,
  };
};

const isOver = (s: GameState) => s.phase === 'finished' || s.phase === 'abandoned';

/** Wall-clock pause delta; a negative delta (clock change) counts as 0 (§2.5). */
function pauseDelta(s: GameState, wallNow: number): number {
  return Math.max(0, wallNow - (s.pauseStartedWall as number));
}

function handle(s: GameState, ev: EngineEvent, npc: NpcModel, fx: Effect[]): GameState {
  switch (ev.type) {
    case 'START': {
      if (s.phase !== 'ready') return s;
      const started: GameState = { ...s, phase: 'countdown', countdownEndsAtNow: ev.now + COUNTDOWN_MS, nextAfterCountdown: true };
      return startNpc(started, npc);
    }

    case 'DIGIT': {
      if (s.phase !== 'answering') return s;
      // §2.1: at most 3 digits; a leading 0 is replaced by the next digit.
      let entry: string;
      if (s.entry === '0') entry = String(ev.digit);
      else if (s.entry.length < MAX_ENTRY_DIGITS) entry = s.entry + String(ev.digit);
      else return s;
      return { ...s, entry, problem: keyed(s, ev.now) };
    }

    case 'BACKSPACE': {
      if (s.phase !== 'answering' || s.entry === '') return s; // ⌫ on empty is a no-op
      return { ...s, entry: s.entry.slice(0, -1), problem: keyed(s, ev.now) };
    }

    case 'SUBMIT': {
      if (s.phase !== 'answering' || s.entry === '') return s; // ✓ is disabled while empty
      const p = s.problem as NonNullable<GameState['problem']>;
      const given = Number(s.entry);
      // The ✓ itself is counted by scoreProblem; a digit was always pressed first, so
      // firstKeyAtNow is already set.
      return scoreProblem(s, ev.now, given === p.fact.answer ? 'right' : 'wrong', given, true, fx);
    }

    case 'SKIP': {
      if (s.phase !== 'answering') return s;
      return scoreProblem(s, ev.now, 'skipped', null, false, fx);
    }

    case 'CONTINUE': {
      if (s.phase !== 'feedback') return s;
      const f = s.feedback as NonNullable<GameState['feedback']>;
      if (ev.now < f.startedAtNow + CONTINUE_AFTER_MS) return s;
      return continueOrFinish(s, ev.now, fx);
    }

    case 'WAKE':
      return s;

    case 'PAUSE':
      return pause(s, ev.now, ev.wallNow);

    case 'RESUME': {
      if (s.phase !== 'paused') return s;
      const total = s.pausedWallMs + pauseDelta(s, ev.wallNow);
      const counted: GameState = { ...s, pausedWallMs: total, pauseStartedWall: null, pausedFrom: null };
      // §2.5, A7: 10:00 of total pause is allowed; anything above abandons.
      if (total > PAUSE_CAP_MS) return abandon(counted, 'pause_cap', fx);
      return { ...counted, phase: 'countdown', countdownEndsAtNow: ev.now + COUNTDOWN_MS, nextAfterCountdown: true };
    }

    case 'END': {
      if (s.phase === 'paused') {
        return abandon({ ...s, pausedWallMs: s.pausedWallMs + pauseDelta(s, ev.wallNow), pauseStartedWall: null }, 'user', fx);
      }
      const closed: GameState =
        s.segmentStartNow === null ? s : { ...s, gameMsBefore: s.gameMsBefore + (ev.now - s.segmentStartNow), segmentStartNow: null };
      return abandon(closed, 'user', fx);
    }
  }
}

/** The problem after one counted key press (digits and ⌫; ✓ is counted by scoreProblem). */
function keyed(s: GameState, now: number): NonNullable<GameState['problem']> {
  const p = s.problem as NonNullable<GameState['problem']>;
  return { ...p, keyPresses: p.keyPresses + 1, firstKeyAtNow: p.firstKeyAtNow ?? now };
}

/**
 * §2.5, A6: freeze game time, void the problem on screen (its fact goes back to the selector),
 * record the wall-clock pause start. From feedback, the already-picked next fact was never shown,
 * so it goes back too, and the pick after the 3-2-1 is made fresh with afterCountdown set (the
 * adaptive selector's warm-up after resume, §4.4). A double PAUSE is a no-op.
 */
function pause(s: GameState, now: number, wallNow: number): GameState {
  if (s.phase !== 'countdown' && s.phase !== 'answering' && s.phase !== 'feedback') return s;
  let t: GameState = s;
  if (s.phase === 'answering') {
    const p = s.problem as NonNullable<GameState['problem']>;
    t = voidFact({ ...t, gameMsBefore: t.gameMsBefore + (now - (t.segmentStartNow as number)), segmentStartNow: null }, factId(p.fact));
  } else if (s.phase === 'feedback' && s.nextPick !== null) {
    t = voidFact(t, s.nextPick.fact);
  }
  return {
    ...t,
    phase: 'paused',
    pausedFrom: s.phase,
    pauseStartedWall: wallNow,
    countdownEndsAtNow: null,
    entry: '',
    problem: null,
    feedback: null,
    nextPick: null,
  };
}

/** §2.7 `step`: pure. */
export const step: Step = (state: GameState, ev: EngineEvent, deps: EngineDeps = defaultDeps) => {
  if (isOver(state)) return { state, effects: [] };
  const fx: Effect[] = [];
  let s = processDue(state, ev.now, deps.npc, fx);
  if (!isOver(s)) s = handle(s, ev, deps.npc, fx);
  if (!isOver(s)) {
    const d = nextDeadline(s);
    if (d !== null) fx.push({ type: 'scheduleWake', atNow: d.at });
  }
  return { state: s, effects: fx };
};
