// Deadlines (PLAN §2.7 engine contract and deadline table, §5.4, A4). Before any event, the
// engine processes every deadline already due, in time order, each at its own deadline time, not
// at the event's time. A late WAKE or a late ✓ therefore never extends a game: if the clock ended
// at T and a ✓ arrives at T + 5 ms, the problem was already dropped at T.
//
// A deadline exactly at `now` is due (deadlines win ties with events). Among deadlines at the
// same instant the order is: countdown end, feedback end, Mode 2 problem limit, NPC event, game
// end. NPC events precede game end because §5.4 applies every NPC outcome with
// nextAt ≤ min(T, 300 000): an NPC problem finishing at exactly 5:00 counts.
import type { NpcModel } from '../ports';
import { gameTotalMs, problemLimitMs } from './rules';
import { applyNpcEvent, continueOrFinish, endByClock, scoreProblem } from './transitions';
import type { Effect, GameState } from './types';

export type DeadlineKind = 'countdownEnd' | 'feedbackEnd' | 'problemLimit' | 'npcEvent' | 'gameEnd';

export interface Deadline {
  /** Monotonic ms. */
  readonly at: number;
  readonly kind: DeadlineKind;
}

const PRIORITY: Readonly<Record<DeadlineKind, number>> = {
  countdownEnd: 0,
  feedbackEnd: 1,
  problemLimit: 2,
  npcEvent: 3,
  gameEnd: 4,
};

/** Every deadline pending in this state, earliest first (ties by PRIORITY). */
export function pendingDeadlines(s: GameState): Deadline[] {
  const out: Deadline[] = [];
  switch (s.phase) {
    case 'countdown':
      out.push({ at: s.countdownEndsAtNow as number, kind: 'countdownEnd' });
      break;
    case 'feedback':
      out.push({ at: (s.feedback as NonNullable<GameState['feedback']>).endsAtNow, kind: 'feedbackEnd' });
      break;
    case 'answering': {
      const start = s.segmentStartNow as number;
      const limit = problemLimitMs(s.config);
      if (limit !== null) {
        out.push({ at: (s.problem as NonNullable<GameState['problem']>).shownAtNow + limit, kind: 'problemLimit' });
      }
      const total = gameTotalMs(s.config);
      if (total !== null) {
        out.push({ at: start + (total - s.gameMsBefore), kind: 'gameEnd' });
        if (s.npc !== null && s.npc.nextAt <= total) {
          out.push({ at: start + (s.npc.nextAt - s.gameMsBefore), kind: 'npcEvent' });
        }
      }
      break;
    }
    default:
      break;
  }
  return out.sort((a, b) => a.at - b.at || PRIORITY[a.kind] - PRIORITY[b.kind]);
}

/** The earliest pending deadline (what `scheduleWake` reports), or null. */
export function nextDeadline(s: GameState): Deadline | null {
  return pendingDeadlines(s)[0] ?? null;
}

/** Applies one deadline at its own time. */
export function applyDeadline(s: GameState, d: Deadline, npc: NpcModel, fx: Effect[]): GameState {
  switch (d.kind) {
    case 'countdownEnd':
    case 'feedbackEnd':
      return continueOrFinish(s, d.at, fx);
    case 'problemLimit':
      // Mode 2 timeout (§2.3): timed_out, 0 points, any partial entry discarded.
      return scoreProblem(s, d.at, 'timed_out', null, false, fx);
    case 'npcEvent':
      return applyNpcEvent(s, npc);
    case 'gameEnd':
      return endByClock(s, fx);
  }
}

/**
 * Processes every deadline due at or before `now`, in time order. Returns the same object when
 * nothing was due. Terminates because each step either leaves a timed phase or moves the NPC's
 * next event strictly later (NPC times are checked to be positive).
 */
export function processDue(state: GameState, now: number, npc: NpcModel, fx: Effect[]): GameState {
  let s = state;
  for (;;) {
    const d = nextDeadline(s);
    if (d === null || d.at > now) return s;
    s = applyDeadline(s, d, npc, fx);
  }
}
