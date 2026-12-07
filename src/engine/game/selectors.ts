// The play screen's read model (PLAN §8.2 Play, §6.9, A3): a pure function of
// (state, now, wallNow?). Remaining times are computed from timestamps and clamped at 0, never
// counted down; a deadline that is due but not yet processed (no WAKE yet) just reads as 0.
// `wallNow` only matters while paused: it adds the running pause to the pause-cap read model
// (§2.5, contracts v2 CR1), with the same arithmetic RESUME uses to abandon.
import { CONTINUE_AFTER_MS, COUNTDOWN_PROBLEMS, PAUSE_CAP_MS, gameTotalMs, overPauseCap, problemLimitMs } from './rules';
import { gameTimeAt, pausedWallTotalAt } from './transitions';
import type { GameState, GameView, Leader, PauseView, View } from './types';

/** PauseView (§2.5): the running pause counts only when `wallNow` is given and the game is paused. */
export function pauseView(s: GameState, wallNow?: number): PauseView {
  const pausedWallMs = wallNow !== undefined && s.phase === 'paused' ? pausedWallTotalAt(s, wallNow) : s.pausedWallMs;
  return { pausedWallMs, capMs: PAUSE_CAP_MS, overCap: overPauseCap(pausedWallMs) };
}

export const view: View = (s: GameState, now: number, wallNow?: number): GameView => {
  const total = gameTotalMs(s.config);
  const limit = problemLimitMs(s.config);
  const p = s.problem;
  const f = s.feedback;

  let problemRemainingMs: number | null = null;
  if (limit !== null && p !== null) {
    // In feedback the per-problem timer rests where the answer stopped it.
    const stoppedAt = f !== null ? f.startedAtNow : now;
    problemRemainingMs = Math.max(0, p.shownAtNow + limit - stoppedAt);
  }

  let npc: GameView['npc'] = null;
  if (s.config.mode === 'versus') {
    const npcScore = s.npc === null ? 0 : s.npc.score;
    const leader: Leader = s.score > npcScore ? 'you' : s.score < npcScore ? 'npc' : 'tie';
    npc = { score: npcScore, leader };
  }

  return {
    phase: s.phase,
    mode: s.config.mode,
    entry: s.entry,
    canSubmit: s.phase === 'answering' && s.entry !== '',
    problem: p === null ? null : { seq: p.seq, op: p.fact.op, left: p.fact.left, right: p.fact.right },
    feedback:
      f === null
        ? null
        : {
            outcome: f.outcome,
            points: f.points,
            correctAnswer: f.correctAnswer,
            givenAnswer: f.givenAnswer,
            canContinue: now >= f.startedAtNow + CONTINUE_AFTER_MS,
          },
    score: s.score,
    right: s.right,
    wrong: s.wrong,
    skipped: s.skipped,
    timedOut: s.timedOut,
    npc,
    countdownRemainingMs: s.phase === 'countdown' ? Math.max(0, (s.countdownEndsAtNow as number) - now) : null,
    gameRemainingMs: total === null ? null : Math.max(0, total - gameTimeAt(s, now)),
    gameTotalMs: total,
    problemRemainingMs,
    problemTotalMs: limit,
    progress:
      s.config.mode === 'countdown'
        ? { current: p !== null ? p.seq : Math.min(s.seq + 1, COUNTDOWN_PROBLEMS), total: COUNTDOWN_PROBLEMS }
        : null,
    pause: pauseView(s, wallNow),
    abandonReason: s.abandonReason,
  };
};
