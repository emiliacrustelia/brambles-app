// CardsRepo (A2, §8.2): one card per (profile, config key); an identical setup reuses its card.
import type { GameConfig, Mode } from '@/engine/game/types';
import type { WallClock } from '@/engine/ports';
import { guard, type SqlDriver } from '../driver';
import type { CardInput, CardsRepo, GameCard, WriteQueue } from '../types';

export interface CardRow {
  id: number;
  profile_id: number;
  mode: string;
  config_json: string;
  config_key: string;
  created_at: number;
  last_played_at: number | null;
}

export const CARD_COLUMNS = `id, profile_id, mode, config_json, config_key, created_at, last_played_at`;

export function toCard(r: CardRow): GameCard {
  return {
    id: r.id,
    profileId: r.profile_id,
    mode: r.mode as Mode,
    config: JSON.parse(r.config_json) as GameConfig,
    configKey: r.config_key,
    createdAt: r.created_at,
    lastPlayedAt: r.last_played_at,
  };
}

export function createCardsRepo(db: SqlDriver, queue: WriteQueue, wallClock: WallClock): CardsRepo {
  return {
    listForProfile: (profileId) =>
      guard(async () =>
        (
          await db.all<CardRow>(
            `SELECT ${CARD_COLUMNS} FROM game_card WHERE profile_id = ?
             ORDER BY last_played_at IS NULL, last_played_at DESC, created_at DESC, id DESC`,
            [profileId],
          )
        ).map(toCard),
      ),

    get: (id) =>
      guard(async () => {
        const row = await db.get<CardRow>(`SELECT ${CARD_COLUMNS} FROM game_card WHERE id = ?`, [id]);
        return row ? toCard(row) : null;
      }),

    upsert: (input: CardInput) =>
      queue.enqueue(async () => {
        await db.run(
          `INSERT INTO game_card (profile_id, mode, config_json, config_key, created_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (profile_id, config_key) DO NOTHING`,
          [input.profileId, input.config.mode, JSON.stringify(input.config), input.configKey, wallClock.now()],
        );
        const row = await db.get<CardRow>(
          `SELECT ${CARD_COLUMNS} FROM game_card WHERE profile_id = ? AND config_key = ?`,
          [input.profileId, input.configKey],
        );
        return toCard(row!);
      }),

    touch: (id) =>
      queue.enqueue(async () => {
        await db.run(`UPDATE game_card SET last_played_at = ? WHERE id = ?`, [wallClock.now(), id]);
      }),
  };
}
