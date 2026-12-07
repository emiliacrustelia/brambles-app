// Q1–Q4: one finished game's results (PLAN §7.3). Hand-written SQL, bound parameters only.
import type { SqlDriver } from '../driver';
import type { Q1Row, Q2Row, Q3Row, Q4Row } from '../types';

/** Q1 Results summary. */
export function resultsSummary(db: SqlDriver, gameId: number): Promise<Q1Row[]> {
  return db.all<Q1Row>(
    `SELECT outcome, COUNT(*) AS n, SUM(points) AS pts
     FROM attempt WHERE game_id = ? GROUP BY outcome`,
    [gameId],
  );
}

/** Q2 Time-per-problem distribution; bin -1 is "ran out" (timed out). */
export function timeHistogram(db: SqlDriver, gameId: number, binMs: number, lastBin: number): Promise<Q2Row[]> {
  return db.all<Q2Row>(
    `SELECT CASE WHEN outcome = 'timed_out' THEN -1
                ELSE MIN(response_ms / CAST(? AS INTEGER), CAST(? AS INTEGER)) END AS bin,
            outcome, COUNT(*) AS n
     FROM attempt WHERE game_id = ?
     GROUP BY bin, outcome ORDER BY bin`,
    [binMs, lastBin, gameId],
  );
}

/** Q3 Ten slowest problems (any outcome; ties broken by order played). */
export function slowest(db: SqlDriver, gameId: number): Promise<Q3Row[]> {
  return db.all<Q3Row>(
    `SELECT seq, op, left_operand, right_operand, correct_answer, given_answer, outcome, response_ms
     FROM attempt WHERE game_id = ?
     ORDER BY response_ms DESC, seq ASC LIMIT 10`,
    [gameId],
  );
}

/** Q4 Skipped, wrong and timed-out problems, in the order played. */
export function misses(db: SqlDriver, gameId: number): Promise<Q4Row[]> {
  return db.all<Q4Row>(
    `SELECT seq, op, left_operand, right_operand, correct_answer, given_answer, outcome
     FROM attempt WHERE game_id = ? AND outcome <> 'right' ORDER BY seq`,
    [gameId],
  );
}
