// BackupRepo (C5 v2 read, C5 v3 restore/reset/delete/checkpoint; PLAN §7.5, §6.7, A21, A39, A41,
// A43, A44). Every method runs on the write queue (so every earlier write has landed, and the
// exclusive transaction never collides with a write). Reads are one transaction, so a snapshot is
// consistent; writes are one transaction each and roll back on any error. Only the whitelisted
// settings are read or replaced (§7.5 check 5); gate state never. Errors carry codes only.
import { AppError } from '@/errors/codes';
import { guard, type SqlDriver } from '../driver';
import type { AppSettings, BackupRepo, BackupRows, BackupSettingKey, DataCounts, WriteQueue } from '../types';
import { toAttempt, type AttemptRow } from './attempts';
import { CARD_COLUMNS, toCard, type CardRow } from './cards';
import { toGame, type GameRow } from './games';
import { PROFILE_COLUMNS, toProfile, type ProfileRow } from './profiles';

/** §7.5 check 5: the only settings a backup carries. */
export const BACKUP_SETTING_KEYS: readonly BackupSettingKey[] = ['onboarding_done', 'last_profile_id'];

const bit = (b: boolean): 0 | 1 => (b ? 1 : 0);

async function insertRows(tx: SqlDriver, rows: BackupRows): Promise<void> {
  for (const p of rows.profiles) {
    await tx.run(
      `INSERT INTO profile (${PROFILE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [p.id, p.nickname, p.colour, p.glyph, p.themePref, p.lightTheme, bit(p.soundOn), bit(p.hapticsOn), p.sortOrder, p.createdAt],
    );
  }
  for (const c of rows.gameCards) {
    await tx.run(`INSERT INTO game_card (${CARD_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?)`, [
      c.id,
      c.profileId,
      c.mode,
      JSON.stringify(c.config),
      c.configKey,
      c.createdAt,
      c.lastPlayedAt,
    ]);
  }
  for (const g of rows.games) {
    await tx.run(
      `INSERT INTO game (id, profile_id, card_id, mode, config_json, config_key, seed, rules_version, app_version,
                         theme_id, status, abandon_reason, started_at, ended_at, game_ms, paused_ms, score,
                         prev_best, record_state, npc_score, npc_right, npc_wrong, npc_skipped, versus_result)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        g.id,
        g.profileId,
        g.cardId,
        g.mode,
        JSON.stringify(g.config),
        g.configKey,
        g.seed,
        g.rulesVersion,
        g.appVersion,
        g.themeId,
        g.status,
        g.abandonReason,
        g.startedAt,
        g.endedAt,
        g.gameMs,
        g.pausedMs,
        g.score,
        g.prevBest,
        g.recordState,
        g.npcScore,
        g.npcRight,
        g.npcWrong,
        g.npcSkipped,
        g.versusResult,
      ],
    );
  }
  for (const a of rows.attempts) {
    await tx.run(
      `INSERT INTO attempt (id, game_id, profile_id, seq, op, fact_row, fact_col, left_operand, right_operand,
                            correct_answer, given_answer, outcome, points, shown_at_ms, response_ms,
                            first_key_ms, key_presses, after_countdown, pick, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        a.id,
        a.gameId,
        a.profileId,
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
        bit(a.afterCountdown),
        a.pick,
        a.createdAt,
      ],
    );
  }
  const s = rows.settings;
  const settings: [BackupSettingKey, unknown][] = [];
  if (s.onboarding_done !== undefined) settings.push(['onboarding_done', s.onboarding_done]);
  if (s.last_profile_id !== undefined) settings.push(['last_profile_id', s.last_profile_id]);
  for (const [key, value] of settings) {
    await tx.run(`INSERT INTO app_setting (key, value) VALUES (?, ?)`, [key, JSON.stringify(value)]);
  }
}

async function deleteRows(tx: SqlDriver): Promise<void> {
  // Children first, so the delete never depends on cascades.
  await tx.run(`DELETE FROM attempt`);
  await tx.run(`DELETE FROM game`);
  await tx.run(`DELETE FROM game_card`);
  await tx.run(`DELETE FROM profile`);
}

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

    counts: (profileId?: number) =>
      queue.enqueue(() =>
        guard(async (): Promise<DataCounts> => {
          const row =
            profileId === undefined
              ? await db.get<DataCounts>(
                  `SELECT (SELECT COUNT(*) FROM profile) AS profiles, (SELECT COUNT(*) FROM game) AS games,
                          (SELECT COUNT(*) FROM attempt) AS attempts`,
                )
              : await db.get<DataCounts>(
                  `SELECT (SELECT COUNT(*) FROM profile WHERE id = ?) AS profiles,
                          (SELECT COUNT(*) FROM game WHERE profile_id = ?) AS games,
                          (SELECT COUNT(*) FROM attempt WHERE profile_id = ?) AS attempts`,
                  [profileId, profileId, profileId],
                );
          return { profiles: row?.profiles ?? 0, games: row?.games ?? 0, attempts: row?.attempts ?? 0 };
        }),
      ),

    replaceAll: (rows: BackupRows) =>
      queue.enqueue(() =>
        guard(() =>
          db.transaction(async (tx) => {
            await deleteRows(tx);
            await tx.run(`DELETE FROM app_setting WHERE key IN (?, ?)`, [...BACKUP_SETTING_KEYS]);
            await insertRows(tx, rows);
            const broken = await tx.all<{ table: string }>(`PRAGMA foreign_key_check`);
            if (broken.length > 0) throw new AppError('DB_INTEGRITY');
          }),
        ),
      ),

    resetProfile: (profileId: number) =>
      queue.enqueue(() =>
        guard(() =>
          db.transaction(async (tx) => {
            await tx.run(`DELETE FROM attempt WHERE profile_id = ?`, [profileId]);
            await tx.run(`DELETE FROM game WHERE profile_id = ?`, [profileId]);
          }),
        ),
      ),

    deleteAll: () =>
      queue.enqueue(() =>
        guard(() =>
          db.transaction(async (tx) => {
            await deleteRows(tx);
            await tx.run(`DELETE FROM app_setting`);
          }),
        ),
      ),

    checkpoint: () =>
      queue.enqueue(() =>
        guard(async () => {
          let rows: { busy: number }[];
          try {
            rows = await db.all<{ busy: number }>(`PRAGMA wal_checkpoint(TRUNCATE)`);
          } catch {
            throw new AppError('DB_CHECKPOINT_FAILED');
          }
          return rows.length > 0 && rows[0].busy === 0;
        }),
      ),
  };
}
