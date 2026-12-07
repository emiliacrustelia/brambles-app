// Contract C4: migration 0001 (drizzle-kit file 0000_init.sql) holds every §7.1 / §4.8 column,
// every §7.2 index and the constraints the plan relies on.
import type Database from 'better-sqlite3';
import { openMigratedDb } from './migrate';

type Col = { name: string; type: string; notnull: number; dflt_value: string | null; pk: number };

// [name, type, NOT NULL, default] per §7.1 (and §4.8 for the adaptive inputs).
const COLUMNS: Record<string, [string, 'INTEGER' | 'TEXT', boolean, string | null][]> = {
  profile: [
    ['id', 'INTEGER', true, null],
    ['nickname', 'TEXT', true, null],
    ['colour', 'TEXT', true, null],
    ['glyph', 'TEXT', true, null],
    ['theme_pref', 'TEXT', true, "'auto'"],
    ['light_theme', 'TEXT', true, "'sunnySquares'"],
    ['sound_on', 'INTEGER', true, '0'],
    ['haptics_on', 'INTEGER', true, '1'],
    ['sort_order', 'INTEGER', true, '0'],
    ['created_at', 'INTEGER', true, null],
  ],
  game_card: [
    ['id', 'INTEGER', true, null],
    ['profile_id', 'INTEGER', true, null],
    ['mode', 'TEXT', true, null],
    ['config_json', 'TEXT', true, null],
    ['config_key', 'TEXT', true, null],
    ['created_at', 'INTEGER', true, null],
    ['last_played_at', 'INTEGER', false, null],
  ],
  game: [
    ['id', 'INTEGER', true, null],
    ['profile_id', 'INTEGER', true, null],
    ['card_id', 'INTEGER', false, null],
    ['mode', 'TEXT', true, null],
    ['config_json', 'TEXT', true, null],
    ['config_key', 'TEXT', true, null],
    ['seed', 'INTEGER', true, null],
    ['rules_version', 'INTEGER', true, null],
    ['app_version', 'TEXT', true, null],
    ['theme_id', 'TEXT', true, null],
    ['status', 'TEXT', true, null],
    ['abandon_reason', 'TEXT', false, null],
    ['started_at', 'INTEGER', true, null],
    ['ended_at', 'INTEGER', false, null],
    ['game_ms', 'INTEGER', false, null],
    ['paused_ms', 'INTEGER', true, '0'],
    ['score', 'INTEGER', false, null],
    ['prev_best', 'INTEGER', false, null],
    ['record_state', 'TEXT', false, null],
    ['npc_score', 'INTEGER', false, null],
    ['npc_right', 'INTEGER', false, null],
    ['npc_wrong', 'INTEGER', false, null],
    ['npc_skipped', 'INTEGER', false, null],
    ['versus_result', 'TEXT', false, null],
  ],
  attempt: [
    ['id', 'INTEGER', true, null],
    ['game_id', 'INTEGER', true, null],
    ['profile_id', 'INTEGER', true, null],
    ['seq', 'INTEGER', true, null],
    ['op', 'TEXT', true, null],
    ['fact_row', 'INTEGER', true, null],
    ['fact_col', 'INTEGER', true, null],
    ['left_operand', 'INTEGER', true, null],
    ['right_operand', 'INTEGER', true, null],
    ['correct_answer', 'INTEGER', true, null],
    ['given_answer', 'INTEGER', false, null],
    ['outcome', 'TEXT', true, null],
    ['points', 'INTEGER', true, null],
    ['shown_at_ms', 'INTEGER', true, null],
    ['response_ms', 'INTEGER', true, null],
    ['first_key_ms', 'INTEGER', false, null],
    ['key_presses', 'INTEGER', true, '0'],
    ['after_countdown', 'INTEGER', true, '0'],
    ['pick', 'TEXT', false, null],
    ['created_at', 'INTEGER', true, null],
  ],
  app_setting: [
    ['key', 'TEXT', true, null],
    ['value', 'TEXT', true, null],
  ],
};

// §7.2 (plus the §7.1 UNIQUE constraints, which drizzle-kit emits as unique indexes).
const INDEXES: [table: string, name: string, unique: boolean, columns: string[]][] = [
  ['attempt', 'attempt_familiarity', false, ['profile_id', 'op', 'fact_row', 'fact_col', 'id']],
  ['attempt', 'attempt_pace', false, ['profile_id', 'op', 'outcome', 'id']],
  ['attempt', 'attempt_game_seq', true, ['game_id', 'seq']],
  ['game', 'game_records', false, ['profile_id', 'config_key', 'status', 'score']],
  ['game', 'game_history', false, ['profile_id', 'mode', 'status', 'started_at']],
  ['game_card', 'game_card_recent', false, ['profile_id', 'last_played_at']],
  ['game_card', 'game_card_profile_config', true, ['profile_id', 'config_key']],
];

let db: Database.Database;
let seq = 0;

function addProfile(nickname = 'Maya', extra: Record<string, unknown> = {}): number {
  const cols = ['nickname', 'colour', 'glyph', 'created_at', ...Object.keys(extra)];
  const vals = [nickname, 'slate', 'circle', 1, ...Object.values(extra)];
  return Number(
    db.prepare(`INSERT INTO profile (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...vals)
      .lastInsertRowid,
  );
}

function addCard(profileId: number, key = 'k1'): number {
  return Number(
    db
      .prepare("INSERT INTO game_card (profile_id, mode, config_json, config_key, created_at) VALUES (?, 'sprint', '{}', ?, 1)")
      .run(profileId, key).lastInsertRowid,
  );
}

function addGame(profileId: number, cardId: number | null = null): number {
  return Number(
    db
      .prepare(
        `INSERT INTO game (profile_id, card_id, mode, config_json, config_key, seed, rules_version, app_version,
           theme_id, status, started_at) VALUES (?, ?, 'sprint', '{}', 'k1', 42, 1, '0.1.0', 'sunnySquares', 'in_progress', 1)`,
      )
      .run(profileId, cardId).lastInsertRowid,
  );
}

function addAttempt(gameId: number, profileId: number, over: Record<string, unknown> = {}) {
  const row: Record<string, unknown> = {
    game_id: gameId,
    profile_id: profileId,
    seq: ++seq,
    op: 'mul',
    fact_row: 7,
    fact_col: 8,
    left_operand: 7,
    right_operand: 8,
    correct_answer: 56,
    given_answer: 56,
    outcome: 'right',
    points: 3,
    shown_at_ms: 0,
    response_ms: 1200,
    created_at: 1,
    ...over,
  };
  const cols = Object.keys(row);
  return db
    .prepare(`INSERT INTO attempt (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
    .run(...Object.values(row));
}

const count = (table: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

beforeEach(() => {
  db = openMigratedDb();
  seq = 0;
});
afterEach(() => db.close());

describe('migration 0001: columns (§7.1, §4.8)', () => {
  it.each(Object.keys(COLUMNS))('%s has exactly the planned columns, types, NOT NULL and defaults', (table) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Col[];
    expect(cols.map((c) => c.name)).toEqual(COLUMNS[table].map(([n]) => n));
    for (const [name, type, notNull, dflt] of COLUMNS[table]) {
      const c = cols.find((x) => x.name === name)!;
      expect([name, c.type.toUpperCase(), c.notnull === 1 || c.pk === 1, c.dflt_value]).toEqual([name, type, notNull, dflt]);
    }
  });

  it('has no tables beyond the plan', () => {
    const tables = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]
    ).map((t) => t.name);
    expect(tables.sort()).toEqual(Object.keys(COLUMNS).sort());
  });
});

describe('migration 0001: indexes (§7.2)', () => {
  it.each(INDEXES)('%s.%s exists with its columns', (table, name, unique, columns) => {
    const list = db.prepare(`PRAGMA index_list(${table})`).all() as { name: string; unique: number }[];
    const idx = list.find((i) => i.name === name);
    expect(idx).toBeDefined();
    expect(idx!.unique === 1).toBe(unique);
    const info = db.prepare(`PRAGMA index_xinfo(${name})`).all() as { name: string | null; key: number; desc: number }[];
    expect(info.filter((c) => c.key === 1).map((c) => c.name)).toEqual(columns);
  });

  it('orders id DESC in attempt_familiarity and attempt_pace, last_played_at DESC in game_card_recent', () => {
    const desc = (index: string, col: string) =>
      (db.prepare(`PRAGMA index_xinfo(${index})`).all() as { name: string; desc: number }[]).find((c) => c.name === col)!.desc;
    expect(desc('attempt_familiarity', 'id')).toBe(1);
    expect(desc('attempt_pace', 'id')).toBe(1);
    expect(desc('game_card_recent', 'last_played_at')).toBe(1);
  });

  it('Q10 uses attempt_pace and Q9 uses attempt_familiarity', () => {
    const plan = (sql: string) =>
      (db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all() as { detail: string }[]).map((r) => r.detail).join(' | ');
    expect(
      plan("SELECT id FROM attempt WHERE profile_id = 1 AND op = 'mul' AND outcome = 'right' ORDER BY id DESC LIMIT 200"),
    ).toContain('attempt_pace');
    expect(plan("SELECT id FROM attempt WHERE profile_id = 1 AND op = 'mul'")).toMatch(/attempt_familiarity|attempt_pace/);
  });
});

describe('migration 0001: constraints', () => {
  it('defaults a new profile to theme_pref auto, light_theme sunnySquares, sound off, haptics on (A35)', () => {
    const id = addProfile();
    expect(db.prepare('SELECT theme_pref, light_theme, sound_on, haptics_on, sort_order FROM profile WHERE id = ?').get(id)).toEqual({
      theme_pref: 'auto',
      light_theme: 'sunnySquares',
      sound_on: 0,
      haptics_on: 1,
      sort_order: 0,
    });
  });

  it("rejects light_theme = 'lanternHour' and an unknown theme_pref", () => {
    expect(() => addProfile('A', { light_theme: 'lanternHour' })).toThrow(/CHECK/);
    expect(() => addProfile('B', { theme_pref: 'neon' })).toThrow(/CHECK/);
    expect(() => addProfile('C', { theme_pref: 'lanternHour' })).not.toThrow();
  });

  it('enforces nickname length 1–16 and 0/1 switches', () => {
    expect(() => addProfile('')).toThrow(/CHECK/);
    expect(() => addProfile('a'.repeat(17))).toThrow(/CHECK/);
    expect(() => addProfile('a'.repeat(16))).not.toThrow();
    expect(() => addProfile('S', { sound_on: 2 })).toThrow(/CHECK/);
    expect(() => addProfile('H', { haptics_on: -1 })).toThrow(/CHECK/);
  });

  it('UNIQUE (nickname COLLATE NOCASE): "maya" is refused while "Maya" exists, allowed after deletion (A42)', () => {
    const id = addProfile('Maya');
    expect(() => addProfile('maya')).toThrow(/UNIQUE/);
    expect(() => addProfile('MAYA')).toThrow(/UNIQUE/);
    db.prepare('DELETE FROM profile WHERE id = ?').run(id);
    expect(() => addProfile('maya')).not.toThrow();
  });

  it('rejects ÷ with row 0, a bad outcome, points other than 3/0/−1 and other bad attempt values', () => {
    const p = addProfile();
    const g = addGame(p);
    expect(() => addAttempt(g, p, { op: 'div', fact_row: 0, fact_col: 5, left_operand: 0, right_operand: 0, correct_answer: 5 })).toThrow(/CHECK/);
    expect(() => addAttempt(g, p, { op: 'div', fact_row: 1, fact_col: 5 })).not.toThrow();
    expect(() => addAttempt(g, p, { op: 'add', fact_row: 0, fact_col: 0 })).not.toThrow();
    expect(() => addAttempt(g, p, { outcome: 'dropped' })).toThrow(/CHECK/);
    for (const points of [1, 2, -3, 4]) expect(() => addAttempt(g, p, { points })).toThrow(/CHECK/);
    for (const points of [3, 0, -1]) expect(() => addAttempt(g, p, { points })).not.toThrow();
    expect(() => addAttempt(g, p, { fact_row: 13 })).toThrow(/CHECK/);
    expect(() => addAttempt(g, p, { fact_col: -1 })).toThrow(/CHECK/);
    expect(() => addAttempt(g, p, { op: 'pow' })).toThrow(/CHECK/);
    expect(() => addAttempt(g, p, { response_ms: -1 })).toThrow(/CHECK/);
    expect(() => addAttempt(g, p, { after_countdown: 2 })).toThrow(/CHECK/);
    expect(() => addAttempt(g, p, { pick: 'random' })).toThrow(/CHECK/);
    expect(() => addAttempt(g, p, { pick: 'bag', first_key_ms: 300, key_presses: 3, after_countdown: 1 })).not.toThrow();
  });

  it('defaults key_presses and after_countdown to 0 and keeps (game_id, seq) unique', () => {
    const p = addProfile();
    const g = addGame(p);
    const id = addAttempt(g, p, { seq: 1 }).lastInsertRowid;
    expect(db.prepare('SELECT key_presses, after_countdown, pick, first_key_ms FROM attempt WHERE id = ?').get(id)).toEqual({
      key_presses: 0,
      after_countdown: 0,
      pick: null,
      first_key_ms: null,
    });
    expect(() => addAttempt(g, p, { seq: 1 })).toThrow(/UNIQUE/);
  });

  it('checks game enums and the card (profile, config key) uniqueness', () => {
    const p = addProfile();
    const g = addGame(p);
    for (const [col, bad] of [
      ['status', 'paused'],
      ['abandon_reason', 'bored'],
      ['record_state', 'best'],
      ['versus_result', 'draw'],
      ['mode', 'zen'],
    ]) {
      expect(() => db.prepare(`UPDATE game SET ${col} = ? WHERE id = ?`).run(bad, g)).toThrow(/CHECK/);
    }
    expect(() =>
      db.prepare("UPDATE game SET status = 'completed', record_state = 'new_record', versus_result = 'tie' WHERE id = ?").run(g),
    ).not.toThrow();
    addCard(p, 'same');
    expect(() => addCard(p, 'same')).toThrow(/UNIQUE/);
    expect(() =>
      db.prepare("INSERT INTO game_card (profile_id, mode, config_json, config_key, created_at) VALUES (?, 'zen', '{}', 'z', 1)").run(p),
    ).toThrow(/CHECK/);
  });

  it('deleting a profile cascades to its cards, games and attempts only (§7.2)', () => {
    const p = addProfile('Maya');
    const q = addProfile('Sam');
    const g = addGame(p, addCard(p));
    addAttempt(g, p);
    addAttempt(g, p);
    const h = addGame(q, addCard(q));
    addAttempt(h, q);
    db.prepare('DELETE FROM profile WHERE id = ?').run(p);
    expect([count('profile'), count('game_card'), count('game'), count('attempt')]).toEqual([1, 1, 1, 1]);
  });

  it('deleting a card sets game.card_id to NULL and keeps the history (§7.2)', () => {
    const p = addProfile();
    const c = addCard(p);
    const g = addGame(p, c);
    addAttempt(g, p);
    db.prepare('DELETE FROM game_card WHERE id = ?').run(c);
    expect(db.prepare('SELECT card_id FROM game WHERE id = ?').get(g)).toEqual({ card_id: null });
    expect(count('attempt')).toBe(1);
  });

  it('deleting a game cascades to its attempts', () => {
    const p = addProfile();
    const g = addGame(p);
    addAttempt(g, p);
    db.prepare('DELETE FROM game WHERE id = ?').run(g);
    expect(count('attempt')).toBe(0);
  });

  it('enforces foreign keys', () => {
    expect(() => addGame(999)).toThrow(/FOREIGN KEY/);
    const p = addProfile();
    expect(() => addAttempt(999, p)).toThrow(/FOREIGN KEY/);
    expect(() => addGame(p, 999)).toThrow(/FOREIGN KEY/);
  });

  it('passes integrity and foreign-key checks', () => {
    expect(db.pragma('integrity_check', { simple: true })).toBe('ok');
    expect(db.pragma('foreign_key_check')).toEqual([]);
  });
});
