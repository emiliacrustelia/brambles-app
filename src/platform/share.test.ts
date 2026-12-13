// The real share adapter over a mocked expo-file-system (A43): files go under <cache>/exports/,
// never the documents directory; delete is idempotent; the sweep removes leftovers and never throws.
import { isErrorCode } from '@/errors/codes';
import { setLogSink } from './log';
import { shareAdapter } from './share';

const mockFs = new Map<string, string>();
const mockDirs = new Set<string>();
let mockFailWrite = false;
let mockFailDelete = false;
let mockFailCopy = false;

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p, i) => (typeof p === 'string' ? p : p.uri).replace(i > 0 ? /^\/+/ : /$^/, '')).join('/');
    }
    get exists() {
      return mockFs.has(this.uri);
    }
    create() {
      mockFs.set(this.uri, '');
    }
    async write(c: string) {
      if (mockFailWrite) throw new Error('disk full');
      mockFs.set(this.uri, c);
    }
    delete() {
      if (mockFailDelete) throw new Error('busy');
      mockFs.delete(this.uri);
    }
    async copy(to: { uri: string }) {
      mockFs.set(to.uri, mockFailCopy ? 'partial' : (mockFs.get(this.uri) ?? ''));
      if (mockFailCopy) throw new Error('disk full at /private/path');
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri).replace(/\/+$/, '')).join('/');
    }
    get exists() {
      return mockDirs.has(this.uri);
    }
    create() {
      mockDirs.add(this.uri);
    }
    list() {
      return [...mockFs.keys()].filter((k) => k.startsWith(`${this.uri}/`)).map((k) => new File(k));
    }
    delete() {
      mockDirs.delete(this.uri);
    }
  }
  return { File, Directory, Paths: { cache: { uri: 'file:///cache' }, document: { uri: 'file:///documents' } } };
});

beforeEach(() => {
  mockFs.clear();
  mockDirs.clear();
  mockFailWrite = false;
  mockFailDelete = false;
  mockFailCopy = false;
});

describe('shareAdapter', () => {
  it('writes under the cache exports folder, never documents', async () => {
    const uri = await shareAdapter.writeExportFile('mathfacts-backup-2026-12-11.json', '{"a":1}');
    expect(uri).toBe('file:///cache/exports/mathfacts-backup-2026-12-11.json');
    expect(uri).not.toContain('documents');
    expect(mockFs.get(uri)).toBe('{"a":1}');
  });

  it('rejects path separators and odd names with EXPORT_WRITE_FAILED only', async () => {
    for (const name of ['../x.json', 'a/b.json', '', '.hidden', 'a\\b']) {
      await expect(shareAdapter.writeExportFile(name, 'x')).rejects.toMatchObject({ code: 'EXPORT_WRITE_FAILED' });
    }
    expect(mockFs.size).toBe(0);
  });

  it('copyExportFile copies into the cache exports folder and leaves the source alone (C8 v5)', async () => {
    mockFs.set('file:///documents/SQLite/mathfacts.db', 'DB');
    const uri = await shareAdapter.copyExportFile('file:///documents/SQLite/mathfacts.db', 'mathfacts-database-2026-12-12.db');
    expect(uri).toBe('file:///cache/exports/mathfacts-database-2026-12-12.db');
    expect(mockFs.get(uri)).toBe('DB');
    expect(mockFs.get('file:///documents/SQLite/mathfacts.db')).toBe('DB');
  });

  it('copyExportFile rejects with EXPORT_WRITE_FAILED only: odd name, missing source, failed copy (partial deleted)', async () => {
    mockFs.set('file:///documents/SQLite/mathfacts.db', 'DB');
    await expect(shareAdapter.copyExportFile('file:///documents/SQLite/mathfacts.db', '../x.db')).rejects.toMatchObject({
      code: 'EXPORT_WRITE_FAILED',
    });
    await expect(shareAdapter.copyExportFile('file:///documents/SQLite/missing.db', 'a.db')).rejects.toMatchObject({
      code: 'EXPORT_WRITE_FAILED',
    });
    mockFailCopy = true;
    const e = await shareAdapter.copyExportFile('file:///documents/SQLite/mathfacts.db', 'a.db').catch((x: unknown) => x);
    expect(e).toMatchObject({ code: 'EXPORT_WRITE_FAILED', message: 'EXPORT_WRITE_FAILED' });
    expect([...mockFs.keys()]).toEqual(['file:///documents/SQLite/mathfacts.db']);
  });

  it('deleteExportFile is idempotent', async () => {
    const uri = await shareAdapter.writeExportFile('a.json', 'x');
    await shareAdapter.deleteExportFile(uri);
    await shareAdapter.deleteExportFile(uri);
    expect(mockFs.size).toBe(0);
  });

  it('sweepExports deletes every leftover and returns the count; none left is 0', async () => {
    await shareAdapter.writeExportFile('a.json', 'x');
    await shareAdapter.writeExportFile('b.csv', 'y');
    expect(await shareAdapter.sweepExports()).toBe(2);
    expect(mockFs.size).toBe(0);
    expect(await shareAdapter.sweepExports()).toBe(0);
  });

  it('deletes a partial file when the write fails (A43)', async () => {
    mockFailWrite = true;
    await expect(shareAdapter.writeExportFile('mathfacts-backup-2026-12-11.json', '{}')).rejects.toMatchObject({
      code: 'EXPORT_WRITE_FAILED',
    });
    expect([...mockFs.keys()]).toEqual([]);
  });

  it('never deletes a file outside the exports folder', async () => {
    mockFs.set('file:///documents/keep.json', 'x');
    mockFs.set('file:///cache/other/keep.json', 'x');
    await shareAdapter.deleteExportFile('file:///documents/keep.json');
    await shareAdapter.deleteExportFile('file:///cache/other/keep.json');
    await shareAdapter.deleteExportFile('file:///cache/exports-evil/keep.json');
    expect(mockFs.size).toBe(2);
  });

  it('never reaches <cache>/undo/: a `..` or sub-path under exports/ is ignored, and the sweep skips it', async () => {
    mockFs.set('file:///cache/undo/undo-1000.json', 'snapshot');
    mockFs.set('file:///cache/exports/sub/x.json', 'x');
    await shareAdapter.deleteExportFile('file:///cache/exports/../undo/undo-1000.json');
    await shareAdapter.deleteExportFile('file:///cache/exports/sub/x.json');
    await shareAdapter.writeExportFile('a.json', 'x');
    await shareAdapter.sweepExports();
    expect(mockFs.has('file:///cache/undo/undo-1000.json')).toBe(true);
  });

  it('logs the C9 v2 codes as warnings when delete or sweep fail, and never throws', async () => {
    const dev = (globalThis as { __DEV__?: boolean }).__DEV__;
    (globalThis as { __DEV__?: boolean }).__DEV__ = true;
    const lines: string[] = [];
    const restore = setLogSink((level, line) => lines.push(`${level} ${line}`));
    try {
      const uri = await shareAdapter.writeExportFile('a.json', 'x');
      mockFailDelete = true;
      await expect(shareAdapter.deleteExportFile(uri)).resolves.toBeUndefined();
      await expect(shareAdapter.sweepExports()).resolves.toBe(0);
    } finally {
      restore();
      (globalThis as { __DEV__?: boolean }).__DEV__ = dev;
    }
    expect(lines).toEqual(['warn [EXPORT_DELETE_FAILED]', 'warn [EXPORT_SWEEP_FAILED]']);
    expect(isErrorCode('EXPORT_DELETE_FAILED') && isErrorCode('EXPORT_SWEEP_FAILED')).toBe(true);
  });
});
