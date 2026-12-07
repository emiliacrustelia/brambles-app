// Q7–Q10 (PLAN §7.3, §4.8). These belong to Increment 2 in the step plan; they are implemented
// here only because the shared repository contract suite (C5, QueriesRepo) exercises them. Q8 and
// Q9 share one `last10` window.
import type { Op } from '@/engine/game/types';
import type { SqlDriver } from '../driver';
import type { Q7Row, Q8Row, Q9Row, Q10Row } from '../types';

/** Q7 Lifetime totals (completed games only). */
export function lifetimeTotals(db: SqlDriver, profileId: number): Promise<Q7Row[]> {
  return db.all<Q7Row>(
    `SELECT a.outcome, COUNT(*) AS n
     FROM attempt a JOIN game g ON g.id = a.game_id
     WHERE a.profile_id = ? AND g.status = 'completed'
     GROUP BY a.outcome`,
    [profileId],
  );
}

/** Q8 Familiarity grid for one operation: last 10 attempts per cell, any game (A7). */
export function familiarity(db: SqlDriver, profileId: number, op: Op): Promise<Q8Row[]> {
  return db.all<Q8Row>(
    `WITH last10 AS (
       SELECT fact_row, fact_col, outcome, response_ms
       FROM (
         SELECT fact_row, fact_col, outcome, response_ms,
                ROW_NUMBER() OVER (PARTITION BY fact_row, fact_col ORDER BY id DESC) AS rn
         FROM attempt
         WHERE profile_id = ? AND op = ?
       )
       WHERE rn <= 10
     ),
     counts AS (
       SELECT fact_row, fact_col, COUNT(*) AS n, SUM(outcome = 'right') AS n_right
       FROM last10 GROUP BY fact_row, fact_col
     ),
     rights AS (
       SELECT fact_row, fact_col, response_ms,
              ROW_NUMBER() OVER (PARTITION BY fact_row, fact_col ORDER BY response_ms) AS k,
              COUNT(*)     OVER (PARTITION BY fact_row, fact_col)                      AS m
       FROM last10 WHERE outcome = 'right'
     ),
     medians AS (
       SELECT fact_row, fact_col, AVG(response_ms) AS median_ms
       FROM rights WHERE k IN ((m + 1) / 2, (m + 2) / 2)
       GROUP BY fact_row, fact_col
     )
     SELECT c.fact_row, c.fact_col, c.n, c.n_right, md.median_ms
     FROM counts c LEFT JOIN medians md USING (fact_row, fact_col)`,
    [profileId, op],
  );
}

/** Q9 per-fact rows (§4.8): the same last-10 window, raw. */
export function factRows(db: SqlDriver, profileId: number, op: Op): Promise<Q9Row[]> {
  return db.all<Q9Row>(
    `SELECT fact_row, fact_col, id, outcome, response_ms, first_key_ms, key_presses, after_countdown, created_at
     FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY fact_row, fact_col ORDER BY id DESC) AS rn
           FROM attempt WHERE profile_id = ? AND op = ?)
     WHERE rn <= 10`,
    [profileId, op],
  );
}

/** Q10 pace baseline (§4.8): the last 200 right answers for one operation. */
export function paceRows(db: SqlDriver, profileId: number, op: Op): Promise<Q10Row[]> {
  return db.all<Q10Row>(
    `SELECT id, fact_row, fact_col, response_ms, first_key_ms, key_presses, after_countdown
     FROM attempt WHERE profile_id = ? AND op = ? AND outcome = 'right'
     ORDER BY id DESC LIMIT 200`,
    [profileId, op],
  );
}
