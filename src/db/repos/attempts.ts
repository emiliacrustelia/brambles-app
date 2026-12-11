// AttemptsRepo (§6.7 "Writes"): each attempt is enqueued the moment it is scored.
import type { AttemptRecord, Op, Outcome, PickReason, Points } from '@/engine/game/types';
import type { WallClock } from '@/engine/ports';
import { guard, type SqlDriver } from '../driver';
import type { AttemptsRepo, StoredAttempt, WriteQueue } from '../types';

export interface AttemptRow {
  id: number;
  game_id: number;
  profile_id: number;
  seq: number;
  op: string;
  fact_row: number;
  fact_col: number;
  left_operand: number;
  right_operand: number;
  correct_answer: number;
  given_answer: number | null;
  outcome: string;
  points: number;
  shown_at_ms: number;
  response_ms: number;
  first_key_ms: number | null;
  key_presses: number;
  after_countdown: number;
  pick: string | null;
  created_at: number;
}

export function toAttempt(r: AttemptRow): StoredAttempt {
  return {
    id: r.id,
    gameId: r.game_id,
    profileId: r.profile_id,
    createdAt: r.created_at,
    seq: r.seq,
    op: r.op as Op,
    factRow: r.fact_row,
    factCol: r.fact_col,
    leftOperand: r.left_operand,
    rightOperand: r.right_operand,
    correctAnswer: r.correct_answer,
    givenAnswer: r.given_answer,
    outcome: r.outcome as Outcome,
    points: r.points as Points,
    shownAtMs: r.shown_at_ms,
    responseMs: r.response_ms,
    firstKeyMs: r.first_key_ms,
    keyPresses: r.key_presses,
    afterCountdown: r.after_countdown === 1,
    pick: r.pick as PickReason,
  };
}

export function createAttemptsRepo(db: SqlDriver, queue: WriteQueue, wallClock: WallClock): AttemptsRepo {
  return {
    insert: (gameId, profileId, a: AttemptRecord) =>
      queue.enqueue(async () => {
        await db.run(
          `INSERT INTO attempt (game_id, profile_id, seq, op, fact_row, fact_col, left_operand, right_operand,
                                correct_answer, given_answer, outcome, points, shown_at_ms, response_ms,
                                first_key_ms, key_presses, after_countdown, pick, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            gameId,
            profileId,
            a.seq,
            a.op,
            a.factRow,
            a.factCol,
            a.leftOperand,
            a.rightOperand,
            a.correctAnswer,
            a.givenAnswer,
            a.outcome,
            a.points,
            a.shownAtMs,
            a.responseMs,
            a.firstKeyMs,
            a.keyPresses,
            a.afterCountdown ? 1 : 0,
            a.pick,
            wallClock.now(),
          ],
        );
      }),

    listForGame: (gameId) =>
      guard(async () =>
        (await db.all<AttemptRow>(`SELECT * FROM attempt WHERE game_id = ? ORDER BY seq`, [gameId])).map(toAttempt),
      ),
  };
}
