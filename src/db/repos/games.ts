// GamesRepo (§2.5, §2.6, §6.7, §6.11). Every write goes through the write queue, so completion
// runs after every attempt enqueued before it, and the completion itself is one transaction.
import type { GameConfig, GameSummary, Mode, VersusResult } from '@/engine/game/types';
import type { WallClock } from '@/engine/ports';
import { AppError } from '@/errors/codes';
import type { ThemeId } from '@/theme/themes';
import { guard, toAppError, type SqlDriver } from '../driver';
import { previousBest } from '../queries/records';
import type {
  AbandonReason,
  CompletedGame,
  Game,
  GamesRepo,
  GameStatus,
  RecordState,
  StartedGame,
  StartGameInput,
  WriteQueue,
} from '../types';

export interface GameRow {
  id: number;
  profile_id: number;
  card_id: number | null;
  mode: string;
  config_json: string;
  config_key: string;
  seed: number;
  rules_version: number;
  app_version: string;
  theme_id: string;
  status: string;
  abandon_reason: string | null;
  started_at: number;
  ended_at: number | null;
  game_ms: number | null;
  paused_ms: number;
  score: number | null;
  prev_best: number | null;
  record_state: string | null;
  npc_score: number | null;
  npc_right: number | null;
  npc_wrong: number | null;
  npc_skipped: number | null;
  versus_result: string | null;
}

export function toGame(r: GameRow): Game {
  return {
    id: r.id,
    profileId: r.profile_id,
    cardId: r.card_id,
    mode: r.mode as Mode,
    config: JSON.parse(r.config_json) as GameConfig,
    configKey: r.config_key,
    seed: r.seed,
    rulesVersion: r.rules_version,
    appVersion: r.app_version,
    themeId: r.theme_id as ThemeId,
    status: r.status as GameStatus,
    abandonReason: r.abandon_reason as AbandonReason | null,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    gameMs: r.game_ms,
    pausedMs: r.paused_ms,
    score: r.score,
    prevBest: r.prev_best,
    recordState: r.record_state as RecordState | null,
    npcScore: r.npc_score,
    npcRight: r.npc_right,
    npcWrong: r.npc_wrong,
    npcSkipped: r.npc_skipped,
    versusResult: r.versus_result as VersusResult | null,
  };
}

/** §2.6 step 2 (A13). */
export function recordStateFor(score: number, prevBest: number | null): RecordState {
  if (prevBest === null) return 'first';
  if (score > prevBest) return 'new_record';
  if (score === prevBest) return 'matched';
  return 'none';
}

export function createGamesRepo(db: SqlDriver, queue: WriteQueue, wallClock: WallClock): GamesRepo {
  return {
    start: (input: StartGameInput): Promise<StartedGame> =>
      queue.enqueue(async () => {
        const startedAt = wallClock.now();
        const res = await db.run(
          `INSERT INTO game (profile_id, card_id, mode, config_json, config_key, seed, rules_version,
                             app_version, theme_id, status, started_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'in_progress', ?)`,
          [
            input.profileId,
            input.cardId,
            input.config.mode,
            JSON.stringify(input.config),
            input.configKey,
            input.seed,
            input.rulesVersion,
            input.appVersion,
            input.themeId,
            startedAt,
          ],
        );
        return { id: res.lastInsertRowId, startedAt };
      }),

    get: (id) =>
      guard(async () => {
        const row = await db.get<GameRow>(`SELECT * FROM game WHERE id = ?`, [id]);
        return row ? toGame(row) : null;
      }),

    complete: (gameId: number, summary: GameSummary): Promise<CompletedGame> =>
      queue.enqueue(async () => {
        try {
          return await db.transaction(async (tx) => {
            const g = await tx.get<{ profile_id: number; config_key: string; status: string }>(
              `SELECT profile_id, config_key, status FROM game WHERE id = ?`,
              [gameId],
            );
            if (!g || g.status !== 'in_progress') throw new AppError('DB_INTEGRITY');
            const prevBest = await previousBest(tx, g.profile_id, g.config_key, gameId);
            const recordState = recordStateFor(summary.score, prevBest);
            const res = await tx.run(
              `UPDATE game SET status = 'completed', score = ?, prev_best = ?, record_state = ?,
                      ended_at = ?, game_ms = ?, paused_ms = ?,
                      npc_score = ?, npc_right = ?, npc_wrong = ?, npc_skipped = ?, versus_result = ?
               WHERE id = ? AND status = 'in_progress'`,
              [
                summary.score,
                prevBest,
                recordState,
                wallClock.now(),
                summary.gameMs,
                summary.pausedMs,
                summary.npc?.score ?? null,
                summary.npc?.right ?? null,
                summary.npc?.wrong ?? null,
                summary.npc?.skipped ?? null,
                summary.versusResult,
                gameId,
              ],
            );
            if (res.changes !== 1) throw new AppError('DB_INTEGRITY');
            return { score: summary.score, prevBest, recordState };
          });
        } catch (e) {
          const code = toAppError(e);
          // A failure that is neither integrity nor disk-full is a rolled-back transaction.
          throw code.code === 'DB_WRITE_FAILED' ? new AppError('DB_TX_ROLLBACK') : code;
        }
      }),

    abandon: (gameId, reason) =>
      queue.enqueue(async () => {
        await db.run(
          `UPDATE game SET status = 'abandoned', abandon_reason = ?, ended_at = ?
           WHERE id = ? AND status = 'in_progress'`,
          [reason, wallClock.now(), gameId],
        );
      }),

    sweepInProgress: () =>
      queue.enqueue(async () => {
        const res = await db.run(
          `UPDATE game SET status = 'abandoned', abandon_reason = 'killed', ended_at = ?
           WHERE status = 'in_progress'`,
          [wallClock.now()],
        );
        return res.changes;
      }),
  };
}
