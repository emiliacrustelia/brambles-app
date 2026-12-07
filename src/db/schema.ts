// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
//
// C4: the Drizzle schema, the typed mirror of migration 0001 (PLAN §7.1, §7.2, §4.8).
// drizzle-kit numbers its first file `0000_*.sql`; the plan calls it migration 0001. Any later
// migration is a contract change. Workflow: edit this file, `npx drizzle-kit generate`, then
// `npm run gen:migrations` (bundles the SQL into migrations/migrations.ts for the app).
//
// Conventions (§7.1): every time is an INTEGER; `*_at` columns are wall-clock epoch ms; `*_ms`
// durations come from the monotonic clock. Booleans are INTEGER 0/1 with a CHECK, exactly as in
// the plan, so the SQL and the JSON backup (§7.5) stay byte-for-byte predictable; repositories
// convert them (src/db/types.ts).
import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/** §7.1 profile.theme_pref: a ThemeId or 'auto' (A16, A35). */
export const THEME_PREF_VALUES = ['squaredPaper', 'cairn', 'lanternHour', 'sunnySquares', 'auto'] as const;
/** §7.1 profile.light_theme: the light theme Automatic uses; never 'lanternHour' (A35). */
export const LIGHT_THEME_VALUES = ['squaredPaper', 'cairn', 'sunnySquares'] as const;
export const MODE_VALUES = ['sprint', 'countdown', 'versus'] as const;
export const GAME_STATUS_VALUES = ['in_progress', 'completed', 'abandoned'] as const;
export const ABANDON_REASON_VALUES = ['user', 'pause_cap', 'killed'] as const;
export const RECORD_STATE_VALUES = ['first', 'new_record', 'matched', 'none'] as const;
export const VERSUS_RESULT_VALUES = ['win', 'loss', 'tie'] as const;
export const OP_VALUES = ['add', 'sub', 'mul', 'div'] as const;
export const OUTCOME_VALUES = ['right', 'wrong', 'skipped', 'timed_out'] as const;
/** §7.1 attempt.pick, §4.3 and §4.8. */
export const PICK_VALUES = [
  'bag',
  'warmup',
  'confidence',
  'retry',
  'rehearsal',
  'struggling',
  'learning',
  'known',
  'new',
] as const;

/** Renders `'a','b'` for a CHECK (… IN (…)) list. Values are the constant lists above only. */
const inList = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(','));

/** §7.1 profile. A22: nickname 1–16 characters; A42: unique ignoring (ASCII) case. */
export const profile = sqliteTable(
  'profile',
  {
    id: integer('id').primaryKey(),
    nickname: text('nickname').notNull(),
    colour: text('colour').notNull(),
    glyph: text('glyph').notNull(),
    themePref: text('theme_pref', { enum: THEME_PREF_VALUES }).notNull().default('auto'),
    lightTheme: text('light_theme', { enum: LIGHT_THEME_VALUES }).notNull().default('sunnySquares'),
    soundOn: integer('sound_on').notNull().default(0),
    hapticsOn: integer('haptics_on').notNull().default(1),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    check('profile_nickname_length', sql`length(${t.nickname}) BETWEEN 1 AND 16`),
    check('profile_theme_pref', sql`${t.themePref} IN (${inList(THEME_PREF_VALUES)})`),
    check('profile_light_theme', sql`${t.lightTheme} IN (${inList(LIGHT_THEME_VALUES)})`),
    check('profile_sound_on', sql`${t.soundOn} IN (0,1)`),
    check('profile_haptics_on', sql`${t.hapticsOn} IN (0,1)`),
    // The plan's table constraint UNIQUE (nickname COLLATE NOCASE), as a unique expression index
    // (drizzle-kit has no expression UNIQUE constraint; the behaviour is identical).
    uniqueIndex('profile_nickname_nocase').on(sql`${t.nickname} COLLATE NOCASE`),
  ],
);

/** §7.1 game_card: parent-saved setups the child can replay (A2). */
export const gameCard = sqliteTable(
  'game_card',
  {
    id: integer('id').primaryKey(),
    profileId: integer('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    mode: text('mode', { enum: MODE_VALUES }).notNull(),
    configJson: text('config_json').notNull(),
    configKey: text('config_key').notNull(),
    createdAt: integer('created_at').notNull(),
    lastPlayedAt: integer('last_played_at'),
  },
  (t) => [
    check('game_card_mode', sql`${t.mode} IN (${inList(MODE_VALUES)})`),
    uniqueIndex('game_card_profile_config').on(t.profileId, t.configKey),
    // §7.2 game_card_recent: child home cards.
    index('game_card_recent').on(t.profileId, sql`${t.lastPlayedAt} DESC`),
  ],
);

/** §7.1 game (§2.6 completion fields, §5.4 NPC totals, A13 record state, A23 score snapshot). */
export const game = sqliteTable(
  'game',
  {
    id: integer('id').primaryKey(),
    profileId: integer('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    cardId: integer('card_id').references(() => gameCard.id, { onDelete: 'set null' }),
    mode: text('mode', { enum: MODE_VALUES }).notNull(),
    configJson: text('config_json').notNull(),
    configKey: text('config_key').notNull(),
    seed: integer('seed').notNull(),
    rulesVersion: integer('rules_version').notNull(),
    appVersion: text('app_version').notNull(),
    themeId: text('theme_id').notNull(),
    status: text('status', { enum: GAME_STATUS_VALUES }).notNull(),
    abandonReason: text('abandon_reason', { enum: ABANDON_REASON_VALUES }),
    startedAt: integer('started_at').notNull(),
    endedAt: integer('ended_at'),
    gameMs: integer('game_ms'),
    pausedMs: integer('paused_ms').notNull().default(0),
    score: integer('score'),
    prevBest: integer('prev_best'),
    recordState: text('record_state', { enum: RECORD_STATE_VALUES }),
    npcScore: integer('npc_score'),
    npcRight: integer('npc_right'),
    npcWrong: integer('npc_wrong'),
    npcSkipped: integer('npc_skipped'),
    versusResult: text('versus_result', { enum: VERSUS_RESULT_VALUES }),
  },
  (t) => [
    check('game_mode', sql`${t.mode} IN (${inList(MODE_VALUES)})`),
    check('game_status', sql`${t.status} IN (${inList(GAME_STATUS_VALUES)})`),
    check('game_abandon_reason', sql`${t.abandonReason} IN (${inList(ABANDON_REASON_VALUES)})`),
    check('game_record_state', sql`${t.recordState} IN (${inList(RECORD_STATE_VALUES)})`),
    check('game_versus_result', sql`${t.versusResult} IN (${inList(VERSUS_RESULT_VALUES)})`),
    // §7.2 game_records: record lookup (Q5).
    index('game_records').on(t.profileId, t.configKey, t.status, t.score),
    // §7.2 game_history: history series (Q6).
    index('game_history').on(t.profileId, t.mode, t.status, t.startedAt),
  ],
);

/** §7.1 attempt, including the §4.8 adaptive inputs (A30). Insertion id = recency (A14). */
export const attempt = sqliteTable(
  'attempt',
  {
    id: integer('id').primaryKey(),
    gameId: integer('game_id')
      .notNull()
      .references(() => game.id, { onDelete: 'cascade' }),
    profileId: integer('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    op: text('op', { enum: OP_VALUES }).notNull(),
    factRow: integer('fact_row').notNull(),
    factCol: integer('fact_col').notNull(),
    leftOperand: integer('left_operand').notNull(),
    rightOperand: integer('right_operand').notNull(),
    correctAnswer: integer('correct_answer').notNull(),
    givenAnswer: integer('given_answer'),
    outcome: text('outcome', { enum: OUTCOME_VALUES }).notNull(),
    points: integer('points').notNull(),
    shownAtMs: integer('shown_at_ms').notNull(),
    responseMs: integer('response_ms').notNull(),
    firstKeyMs: integer('first_key_ms'),
    keyPresses: integer('key_presses').notNull().default(0),
    afterCountdown: integer('after_countdown').notNull().default(0),
    pick: text('pick', { enum: PICK_VALUES }),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    check('attempt_op', sql`${t.op} IN (${inList(OP_VALUES)})`),
    check('attempt_fact_row', sql`${t.factRow} BETWEEN 0 AND 12`),
    check('attempt_fact_col', sql`${t.factCol} BETWEEN 0 AND 12`),
    check('attempt_outcome', sql`${t.outcome} IN (${inList(OUTCOME_VALUES)})`),
    check('attempt_points', sql`${t.points} IN (3,0,-1)`),
    check('attempt_response_ms', sql`${t.responseMs} >= 0`),
    check('attempt_after_countdown', sql`${t.afterCountdown} IN (0,1)`),
    check('attempt_pick', sql`${t.pick} IN (${inList(PICK_VALUES)})`),
    check('attempt_div_row', sql`${t.op} <> 'div' OR ${t.factRow} >= 1`),
    // §7.1 UNIQUE (game_id, seq); §7.2 serves the results screen (Q1–Q4).
    uniqueIndex('attempt_game_seq').on(t.gameId, t.seq),
    // §7.2 attempt_familiarity: fact map (Q8) and per-fact rows (Q9).
    index('attempt_familiarity').on(t.profileId, t.op, t.factRow, t.factCol, sql`${t.id} DESC`),
    // §7.2 / §4.8 attempt_pace: pace baselines (Q10).
    index('attempt_pace').on(t.profileId, t.op, t.outcome, sql`${t.id} DESC`),
  ],
);

/**
 * §7.1 app_setting: JSON values keyed by name. Keys and value shapes are contract C10
 * (`AppSettings` in src/db/types.ts): onboarding_done, last_profile_id, gate_failures,
 * gate_locked_until (A39), restore_in_progress (A41).
 */
export const appSetting = sqliteTable('app_setting', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
