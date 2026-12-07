import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { generate, migrationKey, renderModule } from './gen-migrations.mjs';

const journal = {
  version: '7',
  dialect: 'sqlite',
  entries: [
    { idx: 0, version: '6', when: 1765000000000, tag: '0000_init', breakpoints: true },
    { idx: 1, version: '6', when: 1765000100000, tag: '0001_more', breakpoints: true },
  ],
};

describe('gen-migrations', () => {
  it('uses the keys drizzle-orm/expo-sqlite/migrator looks up', () => {
    assert.equal(migrationKey(0), 'm0000');
    assert.equal(migrationKey(12), 'm0012');
  });

  it('inlines each SQL file, escaped, under its key', () => {
    const sql = { '0000_init': 'CREATE TABLE "a" (x TEXT);\n--> statement-breakpoint\nCREATE INDEX i ON a(x);', '0001_more': "INSERT INTO a VALUES ('it''s');" };
    const src = renderModule(journal, (tag) => sql[tag]);
    assert.match(src, /m0000: "CREATE TABLE \\"a\\" \(x TEXT\);\\n--> statement-breakpoint\\nCREATE INDEX/);
    assert.match(src, /m0001: "INSERT INTO a VALUES \('it''s'\);"/);
    assert.match(src, /"tag": "0000_init"/);
  });

  it('round-trips the SQL text exactly', () => {
    const text = 'a\n"b"\\c\t`d` ${e}';
    const src = renderModule({ entries: [{ idx: 0, tag: 't', when: 1, breakpoints: true }] }, () => text);
    const literal = src.match(/m0000: (".*"),/)[1];
    assert.equal(JSON.parse(literal), text);
  });

  it('rejects duplicate indexes and bad journals', () => {
    assert.throws(() => renderModule({ entries: [{ idx: 0, tag: 'a' }, { idx: 0, tag: 'b' }] }, () => ''), /duplicate/);
    assert.throws(() => renderModule({}, () => ''), /invalid/);
  });

  it('returns null before the first migration exists', () => {
    assert.equal(generate(mkdtempSync(join(tmpdir(), 'mig-'))), null);
  });

  it('fails when a journal entry has no SQL file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mig-'));
    mkdirSync(join(dir, 'meta'));
    writeFileSync(join(dir, 'meta', '_journal.json'), JSON.stringify(journal));
    writeFileSync(join(dir, '0000_init.sql'), 'SELECT 1;');
    assert.throws(() => generate(dir), /0001_more\.sql/);
  });
});
