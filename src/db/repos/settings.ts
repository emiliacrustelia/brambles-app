// SettingsRepo: typed get/set over `app_setting` (§7.1, C10). Values are JSON text. The key is
// always a bound parameter. A stored value that no longer parses reads as unset.
import { guard, type SqlDriver } from '../driver';
import type { AppSettings, SettingKey, SettingsRepo, WriteQueue } from '../types';

export function createSettingsRepo(db: SqlDriver, queue: WriteQueue): SettingsRepo {
  return {
    get: <K extends SettingKey>(key: K) =>
      guard(async (): Promise<AppSettings[K] | null> => {
        const row = await db.get<{ value: string }>(`SELECT value FROM app_setting WHERE key = ?`, [key]);
        if (!row) return null;
        try {
          return JSON.parse(row.value) as AppSettings[K];
        } catch {
          return null;
        }
      }),

    set: (key, value) =>
      queue.enqueue(async () => {
        await db.run(
          `INSERT INTO app_setting (key, value) VALUES (?, ?)
           ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
          [key, JSON.stringify(value)],
        );
      }),

    remove: (key) =>
      queue.enqueue(async () => {
        await db.run(`DELETE FROM app_setting WHERE key = ?`, [key]);
      }),
  };
}
