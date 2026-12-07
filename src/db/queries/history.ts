// Q6: history series per mode (PLAN §7.3): completed games, newest first, best so far per config
// key, at most 50. The window orders by (started_at, id) so equal timestamps stay deterministic.
import type { Mode } from '@/engine/game/types';
import type { SqlDriver } from '../driver';
import type { Q6Row } from '../types';

export function history(db: SqlDriver, profileId: number, mode: Mode): Promise<Q6Row[]> {
  return db.all<Q6Row>(
    `SELECT g.id, g.started_at, g.config_key, g.score, g.record_state, g.versus_result,
            SUM(a.outcome = 'right')                  AS n_right,
            SUM(a.outcome = 'wrong')                  AS n_wrong,
            SUM(a.outcome IN ('skipped','timed_out')) AS n_skipped,
            MAX(g.score) OVER (PARTITION BY g.config_key ORDER BY g.started_at, g.id
                               ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS best_so_far
     FROM game g LEFT JOIN attempt a ON a.game_id = g.id
     WHERE g.profile_id = ? AND g.mode = ? AND g.status = 'completed'
     GROUP BY g.id
     ORDER BY g.started_at DESC, g.id DESC
     LIMIT 50`,
    [profileId, mode],
  );
}
