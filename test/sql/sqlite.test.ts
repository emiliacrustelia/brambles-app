// SQL test harness check (PLAN §14.3): better-sqlite3 opens an in-memory database with the
// pragmas the app relies on (§6.7). Real schema and query tests arrive with step 03b.
import Database from 'better-sqlite3';

describe('better-sqlite3 harness', () => {
  it('opens an in-memory database with foreign keys and STRICT tables', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
    db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, n INTEGER NOT NULL) STRICT');
    expect(() => db.prepare('INSERT INTO t (n) VALUES (?)').run('not a number')).toThrow();
    db.prepare('INSERT INTO t (n) VALUES (?)').run(7);
    expect(db.prepare('SELECT n FROM t').get()).toEqual({ n: 7 });
    db.close();
  });
});
