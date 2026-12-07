// Q5 previous best, and the best for an exact setup (PLAN §7.3, §8.2). Completed games only, one
// profile and one config key (S17).
import type { SqlDriver } from '../driver';
import type { Q5Row } from '../types';

/** Q5: best completed score for (profile, config key) excluding `gameId`. Runs inside the completion transaction. */
export async function previousBest(
  db: SqlDriver,
  profileId: number,
  configKey: string,
  gameId: number,
): Promise<number | null> {
  const row = await db.get<Q5Row>(
    `SELECT MAX(score) AS prev_best FROM game
     WHERE profile_id = ? AND config_key = ?
       AND status = 'completed' AND id <> ?`,
    [profileId, configKey, gameId],
  );
  return row?.prev_best ?? null;
}

/** Best completed score for an exact setup (setup summary, card labels). */
export async function bestScore(db: SqlDriver, profileId: number, configKey: string): Promise<number | null> {
  const row = await db.get<Q5Row>(
    `SELECT MAX(score) AS prev_best FROM game
     WHERE profile_id = ? AND config_key = ? AND status = 'completed'`,
    [profileId, configKey],
  );
  return row?.prev_best ?? null;
}
