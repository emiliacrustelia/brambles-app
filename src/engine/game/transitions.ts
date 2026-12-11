// Shared play-loop transitions (PLAN §2.1–§2.7, §5.4, A4–A8), used both by deadline processing
// (deadlines.ts) and by event handling (step.ts). Every function is pure apart from appending to
// the caller's local effects list. Times: `at` is monotonic ms; game time runs only while a
// problem is on screen (A4). Persisted ms values are rounded to whole ms (§7.1 INTEGER columns);
// the state keeps exact timestamps.
import { AppError } from '@/errors/codes';

import { adaptiveSelector } from '../adaptive/selector';
import { bagSelector } from '../bag';
import { factFromId, factId } from '../facts';
import type { NpcModel } from '../ports';
import { seedStream } from '../rng';
import { pointsFor } from '../scoring';
import type { Selector, SelectorKind } from '../selector';
import { COUNTDOWN_PROBLEMS, MIN_PROBLEM_MS, RIGHT_HOLD_MS, gameTotalMs, problemLimitMs } from './rules';
import type {
  AttemptRecord,
  Effect,
  EngineAbandonReason,
  FactId,
  GameState,
  GameSummary,
  NpcState,
  Outcome,
  VersusResult,
} from './types';

/** The selector implementation for a kind (§4.8): the bag on Off, adaptive on Gentle and Strong. */
export function selectorFor(kind: SelectorKind): Selector<unknown> {
  return (kind === 'bag' ? bagSelector : adaptiveSelector) as Selector<unknown>;
}

/** Game time at monotonic `now` (A4): accumulated segments plus the running one, if any. */
export function gameTimeAt(s: GameState, now: number): number {
  return s.segmentStartNow === null ? s.gameMsBefore : s.gameMsBefore + (now - s.segmentStartNow);
}

/**
 * Wall-clock pause total if the running pause (if any) ended at `wallNow` (§2.5): ended pauses
 * plus `max(0, wallNow − pauseStartedWall)`, so a negative delta from a clock change counts as 0.
 * The one pause arithmetic: RESUME and END in step.ts and `view` (PauseView) all use it.
 */
export function pausedWallTotalAt(s: GameState, wallNow: number): number {
  return s.pauseStartedWall === null ? s.pausedWallMs : s.pausedWallMs + Math.max(0, wallNow - s.pauseStartedWall);
}

/** Modes 1 and 3: game time left before the current segment; null in Mode 2. */
export function gameRemainingBefore(s: GameState): number | null {
  const total = gameTotalMs(s.config);
  return total === null ? null : total - s.gameMsBefore;
}

/**
 * True when the game would continue after the current feedback or countdown: Mode 2 until 20
 * scored problems; Modes 1 and 3 while at least 0.5 s of game time remains (§2.2, §2.3).
 */
export function playContinues(s: GameState): boolean {
  if (s.config.mode === 'countdown') return s.seq < COUNTDOWN_PROBLEMS;
  return (gameRemainingBefore(s) as number) >= MIN_PROBLEM_MS;
}

/** Picks the next fact from the selector on the child stream (§4.8: never on a keypress). */
export function pickNext(s: GameState, afterCountdown: boolean): GameState {
  const sel = selectorFor(s.selector.kind);
  const r = sel.pick(s.selector.state, { seq: s.seq + 1, afterCountdown }, s.childRng);
  return { ...s, nextPick: r.pick, childRng: r.rng, selector: { kind: s.selector.kind, state: r.state } };
}

/** Returns a fact that was picked but never scored (A6) to the selector. */
export function voidFact(s: GameState, id: FactId): GameState {
  const sel = selectorFor(s.selector.kind);
  const r = sel.void(s.selector.state, id, s.childRng);
  return { ...s, childRng: r.rng, selector: { kind: s.selector.kind, state: r.state } };
}

/** Shows the next problem at `at` and starts a game-time segment (§2.7 "draw problem"). */
export function showProblem(s0: GameState, at: number): GameState {
  const s = s0.nextPick === null ? pickNext(s0, s0.nextAfterCountdown) : s0;
  const pick = s.nextPick as NonNullable<GameState['nextPick']>;
  return {
    ...s,
    phase: 'answering',
    countdownEndsAtNow: null,
    entry: '',
    feedback: null,
    nextPick: null,
    nextAfterCountdown: false,
    segmentStartNow: at,
    problem: {
      seq: s.seq + 1,
      fact: factFromId(pick.fact),
      pick: pick.reason,
      shownAtNow: at,
      shownAtGameMs: s.gameMsBefore,
      firstKeyAtNow: null,
      keyPresses: 0,
      afterCountdown: s.nextAfterCountdown,
    },
  };
}

function npcTotals(npc: NpcState | null) {
  return npc === null ? null : { score: npc.score, right: npc.right, wrong: npc.wrong, skipped: npc.skipped };
}

function versusResult(s: GameState): VersusResult | null {
  if (s.config.mode !== 'versus') return null;
  const npcScore = s.npc === null ? 0 : s.npc.score;
  return s.score > npcScore ? 'win' : s.score < npcScore ? 'loss' : 'tie';
}

/** Ends the game (§2.6): Finished, the problem on screen (if any) dropped (A8), `finishGame`. */
export function finish(s: GameState, fx: Effect[]): GameState {
  const done: GameState = {
    ...s,
    phase: 'finished',
    countdownEndsAtNow: null,
    entry: '',
    problem: null,
    feedback: null,
    nextPick: null,
    segmentStartNow: null,
  };
  const summary: GameSummary = {
    score: done.score,
    gameMs: Math.round(done.gameMsBefore),
    pausedMs: Math.round(done.pausedWallMs),
    npc: done.config.mode === 'versus' ? npcTotals(done.npc) ?? { score: 0, right: 0, wrong: 0, skipped: 0 } : null,
    versusResult: versusResult(done),
  };
  fx.push({ type: 'finishGame', summary });
  return done;
}

/** Abandons the game (§2.5, A7). Answered attempts are already persisted. */
export function abandon(s: GameState, reason: EngineAbandonReason, fx: Effect[]): GameState {
  fx.push({ type: 'abandonGame', reason });
  return {
    ...s,
    phase: 'abandoned',
    abandonReason: reason,
    countdownEndsAtNow: null,
    entry: '',
    problem: null,
    feedback: null,
    nextPick: null,
    segmentStartNow: null,
  };
}

/**
 * Countdown end and feedback end (§2.7): Mode 2 finishes after 20 scored problems; Modes 1 and 3
 * finish with under 0.5 s of game time left. Otherwise the next problem shows. The 0.5 s rule
 * also applies after a resume countdown, for the same reason (no problem nobody could answer).
 */
export function continueOrFinish(s: GameState, at: number, fx: Effect[]): GameState {
  return playContinues(s) ? showProblem(s, at) : finish(s, fx);
}

/**
 * Scores the problem on screen at `at` (§2.1): persists the attempt, records it with the
 * selector, closes the game-time segment, starts feedback and, when play continues, picks the
 * next fact (§4.8: the pick runs when feedback starts).
 */
export function scoreProblem(
  s: GameState,
  at: number,
  outcome: Outcome,
  givenAnswer: number | null,
  viaSubmit: boolean,
  fx: Effect[],
): GameState {
  const p = s.problem as NonNullable<GameState['problem']>;
  const points = pointsFor(outcome);
  const keyPresses = p.keyPresses + (viaSubmit ? 1 : 0);
  const limit = problemLimitMs(s.config);
  const responseMs = outcome === 'timed_out' ? (limit as number) : Math.round(at - p.shownAtNow);
  const firstKeyMs = p.firstKeyAtNow === null ? null : Math.round(p.firstKeyAtNow - p.shownAtNow);
  const attempt: AttemptRecord = {
    seq: p.seq,
    op: p.fact.op,
    factRow: p.fact.row,
    factCol: p.fact.col,
    leftOperand: p.fact.left,
    rightOperand: p.fact.right,
    correctAnswer: p.fact.answer,
    givenAnswer,
    outcome,
    points,
    shownAtMs: Math.round(p.shownAtGameMs),
    responseMs,
    firstKeyMs,
    keyPresses,
    afterCountdown: p.afterCountdown,
    pick: p.pick,
  };
  const sel = selectorFor(s.selector.kind);
  const selState = sel.record(s.selector.state, factId(p.fact), {
    outcome,
    responseMs,
    firstKeyMs,
    keyPresses,
    afterCountdown: p.afterCountdown,
  });
  const hold = outcome === 'right' ? RIGHT_HOLD_MS : s.options.wrongAnswerHoldMs;
  const scored: GameState = {
    ...s,
    phase: 'feedback',
    entry: '',
    problem: { ...p, keyPresses },
    feedback: { outcome, points, correctAnswer: p.fact.answer, givenAnswer, startedAtNow: at, endsAtNow: at + hold },
    gameMsBefore: s.gameMsBefore + (at - (s.segmentStartNow as number)),
    segmentStartNow: null,
    seq: p.seq,
    score: s.score + points,
    right: s.right + (outcome === 'right' ? 1 : 0),
    wrong: s.wrong + (outcome === 'wrong' ? 1 : 0),
    skipped: s.skipped + (outcome === 'skipped' ? 1 : 0),
    timedOut: s.timedOut + (outcome === 'timed_out' ? 1 : 0),
    selector: { kind: s.selector.kind, state: selState },
  };
  fx.push({ type: 'persistAttempt', attempt }, { type: 'feedback', kind: outcome });
  return playContinues(scored) ? pickNext(scored, false) : scored;
}

/** Game end in Modes 1 and 3 (§2.2, §2.4, S14): game time is exactly D; the problem is dropped. */
export function endByClock(s: GameState, fx: Effect[]): GameState {
  const total = gameTotalMs(s.config) as number;
  return finish({ ...s, gameMsBefore: total, segmentStartNow: null }, fx);
}

// ------------------------------------------------------------------------------- NPC (§5.4)

function drawNpc(model: NpcModel, npc: NpcState): NpcState {
  const r = model.sample(npc.params, npc.k, npc.rng);
  const t = r.sample.timeMs;
  if (!(typeof t === 'number' && Number.isFinite(t) && t > 0)) throw new AppError('ASSERTION_FAILED');
  return { ...npc, nextAt: npc.nextAt + t, k: npc.k + 1, nextOutcome: r.sample.outcome, rng: r.rng };
}

/** Versus start: calibrate once (§5.3) on the 'npc' stream and draw NPC problem 0 (§5.2). */
export function startNpc(s: GameState, model: NpcModel): GameState {
  if (s.config.mode !== 'versus') return s;
  const params = model.calibrate(s.config.npc);
  const npc = drawNpc(model, {
    nextAt: 0,
    k: 0,
    score: 0,
    right: 0,
    wrong: 0,
    skipped: 0,
    nextOutcome: null,
    params,
    rng: seedStream(s.seed, 'npc'),
  });
  return { ...s, npc };
}

/** Applies the NPC outcome due at `npc.nextAt` and draws the next problem (§5.4). */
export function applyNpcEvent(s: GameState, model: NpcModel): GameState {
  const npc = s.npc as NpcState;
  const o = npc.nextOutcome as NonNullable<NpcState['nextOutcome']>;
  const applied: NpcState = {
    ...npc,
    score: npc.score + pointsFor(o),
    right: npc.right + (o === 'right' ? 1 : 0),
    wrong: npc.wrong + (o === 'wrong' ? 1 : 0),
    skipped: npc.skipped + (o === 'skipped' ? 1 : 0),
  };
  return { ...s, npc: drawNpc(model, applied) };
}
