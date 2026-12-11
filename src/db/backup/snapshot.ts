// Maps one consistent read (Repos.backup.readAll, a single transaction on the write queue) to the
// v1 file shape (PLAN §7.5). Pure apart from the read; nothing here logs row data.
import type { BackupRows, Repos } from '../types';
import { BACKUP_FORMAT, BACKUP_SCHEMA_VERSION, type BackupFileV1, type BackupSettings } from './schema-v1';

const bit = (b: boolean): 0 | 1 => (b ? 1 : 0);

/** `2026-12-05T18:00:00Z` (second precision, UTC). */
export function isoSeconds(epochMs: number): string {
  return new Date(epochMs).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function toBackupFile(rows: BackupRows, exportedAtMs: number, appVersion: string): BackupFileV1 {
  const settings: BackupSettings = {};
  if (rows.settings.onboarding_done !== undefined) settings.onboarding_done = rows.settings.onboarding_done;
  if (rows.settings.last_profile_id !== undefined) settings.last_profile_id = rows.settings.last_profile_id;
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: isoSeconds(exportedAtMs),
    appVersion,
    profiles: rows.profiles.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      colour: p.colour,
      glyph: p.glyph,
      theme_pref: p.themePref,
      light_theme: p.lightTheme,
      sound_on: bit(p.soundOn),
      haptics_on: bit(p.hapticsOn),
      sort_order: p.sortOrder,
      created_at: p.createdAt,
    })),
    gameCards: rows.gameCards.map((c) => ({
      id: c.id,
      profile_id: c.profileId,
      mode: c.mode,
      config_json: c.config,
      config_key: c.configKey,
      created_at: c.createdAt,
      last_played_at: c.lastPlayedAt,
    })),
    games: rows.games.map((g) => ({
      id: g.id,
      profile_id: g.profileId,
      card_id: g.cardId,
      mode: g.mode,
      config_json: g.config,
      config_key: g.configKey,
      seed: g.seed,
      rules_version: g.rulesVersion,
      app_version: g.appVersion,
      theme_id: g.themeId,
      status: g.status,
      abandon_reason: g.abandonReason,
      started_at: g.startedAt,
      ended_at: g.endedAt,
      game_ms: g.gameMs,
      paused_ms: g.pausedMs,
      score: g.score,
      prev_best: g.prevBest,
      record_state: g.recordState,
      npc_score: g.npcScore,
      npc_right: g.npcRight,
      npc_wrong: g.npcWrong,
      npc_skipped: g.npcSkipped,
      versus_result: g.versusResult,
    })),
    attempts: rows.attempts.map((a) => ({
      id: a.id,
      game_id: a.gameId,
      profile_id: a.profileId,
      seq: a.seq,
      op: a.op,
      fact_row: a.factRow,
      fact_col: a.factCol,
      left_operand: a.leftOperand,
      right_operand: a.rightOperand,
      correct_answer: a.correctAnswer,
      given_answer: a.givenAnswer,
      outcome: a.outcome,
      points: a.points,
      shown_at_ms: a.shownAtMs,
      response_ms: a.responseMs,
      first_key_ms: a.firstKeyMs,
      key_presses: a.keyPresses,
      after_countdown: bit(a.afterCountdown),
      pick: a.pick,
      created_at: a.createdAt,
    })),
    settings,
  };
}

/** A consistent snapshot of the whole database as a v1 backup object. */
export async function takeSnapshot(
  repos: Pick<Repos, 'backup'>,
  exportedAtMs: number,
  appVersion: string,
): Promise<BackupFileV1> {
  return toBackupFile(await repos.backup.readAll(), exportedAtMs, appVersion);
}
