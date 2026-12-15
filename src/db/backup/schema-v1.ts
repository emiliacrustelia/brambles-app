// JSON backup format v1 (PLAN §7.5, A21, A39, A41). This file is the written specification the
// Increment 4 restore validates against, so it is strict on purpose:
//
// - Top level has exactly these keys: format, schemaVersion, exportedAt, appVersion, profiles,
//   gameCards, games, attempts, settings. No others, at any level.
// - Row keys are the SQLite column names (snake_case), one key per column, so the file mirrors
//   migration 0001. Booleans are stored the way the columns store them (0 or 1). `config_json` is
//   the parsed config object (not a string); `config_key` must equal the §2.6 key of config_json
//   under a known rules version (1 to RULES_VERSION): for a game, its own `rules_version`; for a
//   card, any of them, since a card keeps the key it was saved under (RULES_VERSION 2, developer
//   decision 2026-12-13). The file format itself is unchanged.
// - Every column value that is a number is a safe integer inside the range given in LIMITS
//   (nullable columns use null). This rule covers column values only: `config_json` may hold a
//   non-integer (a custom opponent's `npc.avgSec`, e.g. 3.5) and is checked with validateConfig
//   and configKey instead.
// - Every list is ordered by id. IDs are unique; cards, games and attempts point to an existing
//   parent. `game.score` equals the sum of attempt points for completed games (A23).
// - `settings` holds only the whitelist (onboarding_done: boolean, last_profile_id: integer).
//   Gate state, restore_in_progress, diagnostics and undo files are never exported or imported.
import type { GameConfig, Mode, Op, Outcome, PickReason, VersusResult } from '@/engine/game/types';
import type { AbandonReason, GameStatus, RecordState } from '../types';

export { BACKUP_SETTING_KEYS } from '../repos/backup';

export const BACKUP_FORMAT = 'mathfacts-backup';
export const BACKUP_SCHEMA_VERSION = 1;

/** Field limits restore enforces (§7.5 checks 1 to 3). Integers are inclusive ranges. */
export const LIMITS = {
  maxFileBytes: 64 * 1024 * 1024,
  maxDepth: 8,
  maxProfiles: 8,
  nicknameLength: { min: 1, max: 16 },
  /** Ids, counts and epoch-ms columns: 0 to Number.MAX_SAFE_INTEGER. */
  safeInt: { min: 0, max: Number.MAX_SAFE_INTEGER },
  /** attempt.points is one of these (CHECK points IN (3,0,-1)). */
  points: [3, 0, -1],
  factIndex: { min: 0, max: 12 },
  /** String limits (characters). */
  stringMax: { exportedAt: 24, appVersion: 32, colour: 32, glyph: 32, themeId: 32, configKey: 200 },
} as const;

export interface BackupProfileRow {
  id: number;
  nickname: string;
  colour: string;
  glyph: string;
  theme_pref: string;
  light_theme: string;
  sound_on: 0 | 1;
  haptics_on: 0 | 1;
  sort_order: number;
  created_at: number;
}

export interface BackupGameCardRow {
  id: number;
  profile_id: number;
  mode: Mode;
  config_json: GameConfig;
  config_key: string;
  created_at: number;
  last_played_at: number | null;
}

export interface BackupGameRow {
  id: number;
  profile_id: number;
  card_id: number | null;
  mode: Mode;
  config_json: GameConfig;
  config_key: string;
  seed: number;
  rules_version: number;
  app_version: string;
  theme_id: string;
  status: GameStatus;
  abandon_reason: AbandonReason | null;
  started_at: number;
  ended_at: number | null;
  game_ms: number | null;
  paused_ms: number;
  score: number | null;
  prev_best: number | null;
  record_state: RecordState | null;
  npc_score: number | null;
  npc_right: number | null;
  npc_wrong: number | null;
  npc_skipped: number | null;
  versus_result: VersusResult | null;
}

export interface BackupAttemptRow {
  id: number;
  game_id: number;
  profile_id: number;
  seq: number;
  op: Op;
  fact_row: number;
  fact_col: number;
  left_operand: number;
  right_operand: number;
  correct_answer: number;
  given_answer: number | null;
  outcome: Outcome;
  points: number;
  shown_at_ms: number;
  response_ms: number;
  first_key_ms: number | null;
  key_presses: number;
  after_countdown: 0 | 1;
  pick: PickReason | null;
  created_at: number;
}

export interface BackupSettings {
  onboarding_done?: boolean;
  last_profile_id?: number;
}

export interface BackupFileV1 {
  format: typeof BACKUP_FORMAT;
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  /** ISO 8601 UTC, second precision: 2026-12-05T18:00:00Z. */
  exportedAt: string;
  appVersion: string;
  profiles: BackupProfileRow[];
  gameCards: BackupGameCardRow[];
  games: BackupGameRow[];
  attempts: BackupAttemptRow[];
  settings: BackupSettings;
}
