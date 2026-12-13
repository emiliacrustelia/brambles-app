// Restore validation, PLAN §7.5 checks 1 to 5 (A21, A41, docs/threat-assessment.md T15). One pure
// function: it reads text, never the database, never the clock, and it never throws. Anything it
// does not understand is a rejection; the result carries a warning reason only, never a row value
// (§6.13). The v1 file format is specified in schema-v1.ts.
//
// Order: size, JSON nesting depth (scanned before parsing, so a hostile file cannot exhaust the
// parser's stack), parse, `format` and `schemaVersion` (a newer schema is told apart), unknown keys
// and forbidden keys at every level, value ranges, integrity (parents, uniqueness, config_json,
// config_key, A23 score), settings whitelist.
import { configKeyAt, isKnownRulesVersion, validateConfig } from '@/engine/config';
import { RULES_VERSION, type GameConfig } from '@/engine/game/types';
import type { WarningReason } from '@/errors/codes';
import { validateNickname } from '@/features/profiles/nickname';
import type { ThemeId } from '@/theme/themes';
import type { LightThemeId, ThemePref } from '@/theme/types';
import {
  ABANDON_REASON_VALUES,
  GAME_STATUS_VALUES,
  LIGHT_THEME_VALUES,
  MODE_VALUES,
  OP_VALUES,
  OUTCOME_VALUES,
  PICK_VALUES,
  RECORD_STATE_VALUES,
  THEME_PREF_VALUES,
  VERSUS_RESULT_VALUES,
} from '../schema';
import type { BackupRows, DataCounts, Game, GameCard, Profile, StoredAttempt } from '../types';
import { BACKUP_FORMAT, BACKUP_SCHEMA_VERSION, LIMITS } from './schema-v1';

export type RestoreRejection = Extract<
  WarningReason,
  'RESTORE_TOO_LARGE' | 'RESTORE_BAD_FORMAT' | 'RESTORE_NEWER_SCHEMA' | 'RESTORE_INVALID_ROWS'
>;

export type ValidateBackupResult =
  | { readonly ok: true; readonly rows: BackupRows; readonly counts: DataCounts }
  | { readonly ok: false; readonly reason: RestoreRejection };

class Reject extends Error {
  constructor(readonly reason: RestoreRejection) {
    super(reason);
  }
}
const bad = (): never => {
  throw new Reject('RESTORE_BAD_FORMAT');
};
const invalid = (): never => {
  throw new Reject('RESTORE_INVALID_ROWS');
};

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const TOP_KEYS = ['format', 'schemaVersion', 'exportedAt', 'appVersion', 'profiles', 'gameCards', 'games', 'attempts', 'settings'];
const PROFILE_KEYS = ['id', 'nickname', 'colour', 'glyph', 'theme_pref', 'light_theme', 'sound_on', 'haptics_on', 'sort_order', 'created_at'];
const CARD_KEYS = ['id', 'profile_id', 'mode', 'config_json', 'config_key', 'created_at', 'last_played_at'];
const GAME_KEYS = [
  'id', 'profile_id', 'card_id', 'mode', 'config_json', 'config_key', 'seed', 'rules_version', 'app_version', 'theme_id',
  'status', 'abandon_reason', 'started_at', 'ended_at', 'game_ms', 'paused_ms', 'score', 'prev_best', 'record_state',
  'npc_score', 'npc_right', 'npc_wrong', 'npc_skipped', 'versus_result',
];
const ATTEMPT_KEYS = [
  'id', 'game_id', 'profile_id', 'seq', 'op', 'fact_row', 'fact_col', 'left_operand', 'right_operand', 'correct_answer',
  'given_answer', 'outcome', 'points', 'shown_at_ms', 'response_ms', 'first_key_ms', 'key_presses', 'after_countdown',
  'pick', 'created_at',
];
const SETTING_KEYS = ['onboarding_done', 'last_profile_id'];

// ------------------------------------------------------------------------------- check 1 and 2

/** Deepest `{`/`[` nesting in JSON text, scanned without recursion. Strings are skipped. */
export function jsonDepth(text: string): number {
  let depth = 0;
  let max = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (inString) {
      if (c === 0x5c) i++; // backslash: skip the escaped character
      else if (c === 0x22) inString = false;
    } else if (c === 0x22) inString = true;
    else if (c === 0x7b || c === 0x5b) {
      depth++;
      if (depth > max) max = depth;
      if (max > LIMITS.maxDepth) return max; // no need to read on
    } else if (c === 0x7d || c === 0x5d) depth--;
  }
  return max;
}

/** Plain object (not an array, not null) whose own keys are all in `allowed` and none forbidden. */
function record(v: unknown, allowed: readonly string[], rejectAs: () => never): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return rejectAs();
  const keys = Object.keys(v);
  for (const k of keys) if (FORBIDDEN_KEYS.has(k) || !allowed.includes(k)) return rejectAs();
  return v as Record<string, unknown>;
}

/** Rejects `__proto__`, `constructor` and `prototype` anywhere in the tree (own keys, any depth ≤ 8). */
function scanForbidden(v: unknown): void {
  if (typeof v !== 'object' || v === null) return;
  if (Array.isArray(v)) {
    for (const x of v) scanForbidden(x);
    return;
  }
  for (const k of Object.keys(v)) {
    if (FORBIDDEN_KEYS.has(k)) bad();
    scanForbidden((v as Record<string, unknown>)[k]);
  }
}

// ------------------------------------------------------------------------------- value helpers

const isSafe = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && !Object.is(v, -0);

function int(v: unknown, min: number = 0, max: number = Number.MAX_SAFE_INTEGER): number {
  if (!isSafe(v) || v < min || v > max) return invalid();
  return v;
}
const nullableInt = (v: unknown, min?: number, max?: number): number | null => (v === null ? null : int(v, min, max));
const id = (v: unknown): number => int(v, 1);

function bit(v: unknown): boolean {
  if (v !== 0 && v !== 1) return invalid();
  return v === 1;
}

function oneOf<T extends string>(v: unknown, set: readonly T[]): T {
  if (typeof v !== 'string' || !set.includes(v as T)) return invalid();
  return v as T;
}
const nullableOneOf = <T extends string>(v: unknown, set: readonly T[]): T | null => (v === null ? null : oneOf(v, set));

const HAS_CONTROL = /[\u0000-\u001f\u007f-\u009f​-‍‪-‮⁦-⁩﻿]/;

function str(v: unknown, min: number, max: number): string {
  if (typeof v !== 'string' || v.length < min || v.length > max || HAS_CONTROL.test(v)) return invalid();
  return v;
}
const KEYLIKE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
function keyString(v: unknown, max: number): string {
  const s = str(v, 1, max);
  if (!KEYLIKE.test(s)) return invalid();
  return s;
}

/** SQLite's NOCASE folds ASCII only; the validator folds the same way so what passes also inserts. */
const asciiFold = (s: string): string => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

function list(v: unknown): unknown[] {
  if (!Array.isArray(v)) return invalid();
  return v;
}

// ------------------------------------------------------------------------------- rows

function profileRow(v: unknown): Profile {
  const r = record(v, PROFILE_KEYS, invalid);
  if (PROFILE_KEYS.some((k) => !(k in r))) return invalid();
  if (typeof r.nickname !== 'string') return invalid();
  const nick = validateNickname(r.nickname);
  // A stored nickname is already normalised (A22): anything the validator would change is refused.
  if (!nick.ok || nick.value !== r.nickname) return invalid();
  return {
    id: id(r.id),
    nickname: nick.value,
    colour: keyString(r.colour, LIMITS.stringMax.colour),
    glyph: keyString(r.glyph, LIMITS.stringMax.glyph),
    themePref: oneOf(r.theme_pref, THEME_PREF_VALUES) as ThemePref,
    lightTheme: oneOf(r.light_theme, LIGHT_THEME_VALUES) as LightThemeId,
    soundOn: bit(r.sound_on),
    hapticsOn: bit(r.haptics_on),
    sortOrder: int(r.sort_order),
    createdAt: int(r.created_at),
  };
}

/**
 * config_json must pass validateConfig for its mode and its key must be the recomputed one under
 * one of `versions` (rules versions 1 to RULES_VERSION: rows stored before a bump keep their key,
 * developer decision 2026-12-13).
 */
function configPair(mode: string, configJson: unknown, key: unknown, versions: readonly number[]): { config: GameConfig; key: string } {
  const checked = validateConfig(configJson);
  if (!checked.ok || checked.config.mode !== mode) return invalid();
  const expected = versions.map((v) => configKeyAt(checked.config, v)).find((k) => k === key);
  if (expected === undefined || expected.length > LIMITS.stringMax.configKey) return invalid();
  // The validated input itself is kept (not the fresh copy), so key order survives export -> restore -> export.
  return { config: configJson as GameConfig, key: expected };
}

const ALL_RULES_VERSIONS: readonly number[] = Array.from({ length: RULES_VERSION }, (_, k) => k + 1);

function cardRow(v: unknown): GameCard {
  const r = record(v, CARD_KEYS, invalid);
  if (CARD_KEYS.some((k) => !(k in r))) return invalid();
  const mode = oneOf(r.mode, MODE_VALUES);
  // A card keeps the key it was saved under (any known rules version).
  const { config, key } = configPair(mode, r.config_json, r.config_key, ALL_RULES_VERSIONS);
  return {
    id: id(r.id),
    profileId: id(r.profile_id),
    mode,
    config,
    configKey: key,
    createdAt: int(r.created_at),
    lastPlayedAt: nullableInt(r.last_played_at),
  };
}

function gameRow(v: unknown): Game {
  const r = record(v, GAME_KEYS, invalid);
  if (GAME_KEYS.some((k) => !(k in r))) return invalid();
  const mode = oneOf(r.mode, MODE_VALUES);
  // A game's key carries its own rules version, which must be one this app knows.
  const rulesVersion = int(r.rules_version);
  if (!isKnownRulesVersion(rulesVersion)) return invalid();
  const { config, key } = configPair(mode, r.config_json, r.config_key, [rulesVersion]);
  return {
    id: id(r.id),
    profileId: id(r.profile_id),
    cardId: r.card_id === null ? null : id(r.card_id),
    mode,
    config,
    configKey: key,
    seed: int(r.seed),
    rulesVersion,
    appVersion: str(r.app_version, 1, LIMITS.stringMax.appVersion),
    themeId: keyString(r.theme_id, LIMITS.stringMax.themeId) as ThemeId,
    status: oneOf(r.status, GAME_STATUS_VALUES),
    abandonReason: nullableOneOf(r.abandon_reason, ABANDON_REASON_VALUES),
    startedAt: int(r.started_at),
    endedAt: nullableInt(r.ended_at),
    gameMs: nullableInt(r.game_ms),
    pausedMs: int(r.paused_ms),
    // A score is a sum of 3, 0 and -1 points, so it can be negative.
    score: nullableInt(r.score, -Number.MAX_SAFE_INTEGER),
    prevBest: nullableInt(r.prev_best, -Number.MAX_SAFE_INTEGER),
    recordState: nullableOneOf(r.record_state, RECORD_STATE_VALUES),
    npcScore: nullableInt(r.npc_score, -Number.MAX_SAFE_INTEGER),
    npcRight: nullableInt(r.npc_right),
    npcWrong: nullableInt(r.npc_wrong),
    npcSkipped: nullableInt(r.npc_skipped),
    versusResult: nullableOneOf(r.versus_result, VERSUS_RESULT_VALUES),
  };
}

const FACT_MAX = 144; // 12 × 12, the largest operand or answer

function attemptRow(v: unknown): StoredAttempt {
  const r = record(v, ATTEMPT_KEYS, invalid);
  if (ATTEMPT_KEYS.some((k) => !(k in r))) return invalid();
  const op = oneOf(r.op, OP_VALUES);
  const factRow = int(r.fact_row, LIMITS.factIndex.min, LIMITS.factIndex.max);
  if (op === 'div' && factRow < 1) return invalid();
  const points = int(r.points, -1, 3);
  if (!(LIMITS.points as readonly number[]).includes(points)) return invalid();
  return {
    id: id(r.id),
    gameId: id(r.game_id),
    profileId: id(r.profile_id),
    seq: int(r.seq),
    op,
    factRow,
    factCol: int(r.fact_col, LIMITS.factIndex.min, LIMITS.factIndex.max),
    leftOperand: int(r.left_operand, 0, FACT_MAX),
    rightOperand: int(r.right_operand, 0, FACT_MAX),
    correctAnswer: int(r.correct_answer, 0, FACT_MAX),
    givenAnswer: nullableInt(r.given_answer),
    outcome: oneOf(r.outcome, OUTCOME_VALUES),
    points: points as StoredAttempt['points'],
    shownAtMs: int(r.shown_at_ms),
    responseMs: int(r.response_ms),
    firstKeyMs: nullableInt(r.first_key_ms),
    keyPresses: int(r.key_presses),
    afterCountdown: bit(r.after_countdown),
    pick: nullableOneOf(r.pick, PICK_VALUES) as StoredAttempt['pick'],
    createdAt: int(r.created_at),
  };
}

// ------------------------------------------------------------------------------- integrity (check 4)

function checkIntegrity(rows: BackupRows): void {
  const unique = (values: readonly (string | number)[]) => new Set(values).size === values.length;
  if (rows.profiles.length > LIMITS.maxProfiles) invalid();
  if (!unique(rows.profiles.map((p) => p.id))) invalid();
  if (!unique(rows.profiles.map((p) => asciiFold(p.nickname)))) invalid();
  if (!unique(rows.gameCards.map((c) => c.id))) invalid();
  if (!unique(rows.gameCards.map((c) => `${c.profileId}|${c.configKey}`))) invalid();
  if (!unique(rows.games.map((g) => g.id))) invalid();
  if (!unique(rows.attempts.map((a) => a.id))) invalid();
  if (!unique(rows.attempts.map((a) => `${a.gameId}|${a.seq}`))) invalid();

  const profileIds = new Set(rows.profiles.map((p) => p.id));
  const cardIds = new Set(rows.gameCards.map((c) => c.id));
  const gameProfile = new Map(rows.games.map((g) => [g.id, g.profileId]));
  if (!rows.gameCards.every((c) => profileIds.has(c.profileId))) invalid();
  if (!rows.games.every((g) => profileIds.has(g.profileId) && (g.cardId === null || cardIds.has(g.cardId)))) invalid();
  // An attempt belongs to its game's child (the repositories always write it that way).
  if (!rows.attempts.every((a) => gameProfile.get(a.gameId) === a.profileId)) invalid();

  // A23: a completed game's score is the sum of its attempts' points.
  const sums = new Map<number, number>();
  for (const a of rows.attempts) sums.set(a.gameId, (sums.get(a.gameId) ?? 0) + a.points);
  for (const g of rows.games) if (g.status === 'completed' && g.score !== (sums.get(g.id) ?? 0)) invalid();
}

// ------------------------------------------------------------------------------- entry point

function build(text: string): { rows: BackupRows; counts: DataCounts } {
  if (text.length > LIMITS.maxFileBytes) throw new Reject('RESTORE_TOO_LARGE');
  if (jsonDepth(text) > LIMITS.maxDepth) bad();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return bad();
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return bad();
  const top = parsed as Record<string, unknown>;
  if (top.format !== BACKUP_FORMAT) bad();
  if (typeof top.schemaVersion !== 'number' || !Number.isSafeInteger(top.schemaVersion) || top.schemaVersion < 1) bad();
  if ((top.schemaVersion as number) > BACKUP_SCHEMA_VERSION) throw new Reject('RESTORE_NEWER_SCHEMA');
  if (top.schemaVersion !== BACKUP_SCHEMA_VERSION) bad();
  record(top, TOP_KEYS, bad);
  scanForbidden(top);
  if (TOP_KEYS.some((k) => !(k in top))) bad();
  if (typeof top.exportedAt !== 'string' || top.exportedAt.length > LIMITS.stringMax.exportedAt) bad();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(top.exportedAt as string)) bad();
  str(top.appVersion, 1, LIMITS.stringMax.appVersion);

  const profiles = list(top.profiles).map(profileRow);
  const gameCards = list(top.gameCards).map(cardRow);
  const games = list(top.games).map(gameRow);
  const attempts = list(top.attempts).map(attemptRow);

  const s = record(top.settings, SETTING_KEYS, invalid);
  const settings: { onboarding_done?: boolean; last_profile_id?: number } = {};
  if ('onboarding_done' in s) {
    if (typeof s.onboarding_done !== 'boolean') invalid();
    settings.onboarding_done = s.onboarding_done as boolean;
  }
  if ('last_profile_id' in s) settings.last_profile_id = id(s.last_profile_id);

  const rows: BackupRows = { profiles, gameCards, games, attempts, settings };
  checkIntegrity(rows);
  return { rows, counts: { profiles: profiles.length, games: games.length, attempts: attempts.length } };
}

/**
 * Checks a picked file's text (or an undo snapshot) and maps it to the rows `replaceAll` takes.
 * `text.length` stands in for the byte size: the 64 MB check on the real size already ran before
 * the file was read (`DocumentPickerAdapter.readText`), and UTF-16 units never exceed bytes.
 * Never throws; a rejection carries a reason only.
 */
export function validateBackup(text: string): ValidateBackupResult {
  try {
    return { ok: true, ...build(text) };
  } catch (e) {
    return { ok: false, reason: e instanceof Reject ? e.reason : 'RESTORE_BAD_FORMAT' };
  }
}
