// BackupRepo (C5 v2, PLAN §7.5, A21, A41, A43): reads every row a backup, undo snapshot or CSV
// export needs. It runs on the write queue (so every earlier write has landed, and the exclusive
// transaction never collides with a write) and reads all tables in one transaction, so the
// snapshot is consistent. Only the whitelisted settings are read (§7.5 check 5); gate state never.
import { guard, type SqlDriver } from '../driver';
import type { AppSettings, BackupRepo, BackupRows, BackupSettingKey, WriteQueue } from '../types';
import { toAttempt, type AttemptRow } from './attempts';
import { CARD_COLUMNS, toCard, type CardRow } from './cards';
import { toGame, type GameRow } from './games';
import { PROFILE_COLUMNS, toProfile, type ProfileRow } from './profiles';

/** §7.5 check 5: the only settings a backup carries. */
export const BACKUP_SETTING_KEYS: readonly BackupSettingKey[] = ['onboarding_done', 'last_profile_id'];

export function createBackupRepo(db: SqlDriver, queue: WriteQueue): BackupRepo {
  return {
    readAll: () =>
      queue.enqueue(() =>
        guard(() =>
          db.transaction(async (tx): Promise<BackupRows> => {
            const profiles = (await tx.all<ProfileRow>(`SELECT ${PROFILE_COLUMNS} FROM profile ORDER BY id`)).map(
              toProfile,
            );
            const gameCards = (await tx.all<CardRow>(`SELECT ${CARD_COLUMNS} FROM game_card ORDER BY id`)).map(toCard);
            const games = (await tx.all<GameRow>(`SELECT * FROM game ORDER BY id`)).map(toGame);
            const attempts = (await tx.all<AttemptRow>(`SELECT * FROM attempt ORDER BY id`)).map(toAttempt);
            const rows = await tx.all<{ key: string; value: string }>(
              `SELECT key, value FROM app_setting WHERE key IN (?, ?) ORDER BY key`,
              [...BACKUP_SETTING_KEYS],
            );
            const settings: Partial<Pick<AppSettings, BackupSettingKey>> = {};
            for (const row of rows) {
              try {
                const value: unknown = JSON.parse(row.value);
                if (row.key === 'onboarding_done' && typeof value === 'boolean') settings.onboarding_done = value;
                if (row.key === 'last_profile_id' && typeof value === 'number') settings.last_profile_id = value;
              } catch {
                // A stored value that no longer parses reads as unset, as in SettingsRepo.get.
              }
            }
            return { profiles, gameCards, games, attempts, settings };
          }),
        ),
      ),
  };
}
