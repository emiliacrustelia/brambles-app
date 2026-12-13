// The real undo-file and document-picker adapters over a mocked expo-file-system (PLAN §7.5, A39,
// A41, C8 v6): undo files live in <cache>/undo/ on iOS (Library/Caches, never backed up) and in
// <documents>/undo/ on Android (outside SQLite/, so the A44 backup rules leave it out), one at a
// time, only `undo-<digits>.json` names are read; the picker checks size before reading and never
// leaks names.
import { Platform } from 'react-native';
import { isAppError } from '@/errors/codes';
import { documentPickerAdapter } from './documentPicker';
import { createUndoFilesAdapter, undoFilesAdapter, type UndoFilesOs } from './undoFiles';

const mockFs = new Map<string, string>();
const mockDirs = new Set<string>();
const mockFlags = { failWrite: false, failDelete: false };
const mockPicked: { result: unknown } = { result: { canceled: true, assets: [] } };
let mockPickOptions: unknown = null;
const mockSizes = new Map<string, number>();

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async (options: unknown) => {
    mockPickOptions = options;
    return mockPicked.result;
  }),
}));

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p, i) => (typeof p === 'string' ? p : p.uri).replace(i > 0 ? /^\/+/ : /$^/, '')).join('/');
    }
    get name() {
      return this.uri.slice(this.uri.lastIndexOf('/') + 1);
    }
    get exists() {
      return mockFs.has(this.uri);
    }
    get size() {
      return mockSizes.get(this.uri) ?? (mockFs.get(this.uri) ?? '').length;
    }
    create() {
      mockFs.set(this.uri, '');
    }
    async write(c: string) {
      if (mockFlags.failWrite) throw new Error('disk full /private/x');
      mockFs.set(this.uri, c);
    }
    async text() {
      const v = mockFs.get(this.uri);
      if (v === undefined) throw new Error('missing');
      return v;
    }
    delete() {
      if (mockFlags.failDelete) throw new Error('busy');
      mockFs.delete(this.uri);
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
  }
  return { File, Directory, Paths: { cache: { uri: 'file:///cache' }, document: { uri: 'file:///documents' } } };
});

beforeEach(() => {
  mockFs.clear();
  mockDirs.clear();
  mockSizes.clear();
  mockFlags.failWrite = false;
  mockFlags.failDelete = false;
  mockPicked.result = { canceled: true, assets: [] };
  mockPickOptions = null;
});

async function code(p: Promise<unknown>): Promise<string | null> {
  const e = await p.then(
    () => null,
    (err: unknown) => err,
  );
  return isAppError(e) ? e.code : e === null ? null : 'NOT_AN_APP_ERROR';
}

const BASES: Record<UndoFilesOs, { base: string; other: string }> = {
  ios: { base: 'file:///cache', other: 'file:///documents' },
  android: { base: 'file:///documents', other: 'file:///cache' },
};

describe.each(['ios', 'android'] as const)('undoFilesAdapter on %s', (os) => {
  const { base, other } = BASES[os];
  const undo = createUndoFilesAdapter(os);

  it(`writes ${base}/undo/undo-<ms>.json, never under SQLite/ or ${other}`, async () => {
    const f = await undo.write(1_700_000_000_000, '{"a":1}');
    expect(f).toEqual({ uri: `${base}/undo/undo-1700000000000.json`, createdAt: 1_700_000_000_000 });
    expect(f.uri).not.toContain('SQLite');
    expect(f.uri.startsWith(other)).toBe(false);
    expect([...mockFs.keys()]).toEqual([`${base}/undo/undo-1700000000000.json`]);
    expect(await undo.read(f)).toBe('{"a":1}');
  });

  it('keeps at most one snapshot: the next write replaces the last', async () => {
    await undo.write(1000, 'one');
    await undo.write(2000, 'two');
    expect([...mockFs.keys()]).toEqual([`${base}/undo/undo-2000.json`]);
    expect(await undo.latest()).toEqual({ uri: `${base}/undo/undo-2000.json`, createdAt: 2000 });
  });

  it('latest ignores other names, is null when there is nothing (or the folder is missing), and ignores the other base', async () => {
    expect(await undo.latest()).toBeNull();
    mockDirs.add(`${base}/undo`);
    mockFs.set(`${base}/undo/notes.txt`, 'x');
    mockFs.set(`${base}/undo/undo-abc.json`, 'x');
    mockDirs.add(`${other}/undo`);
    mockFs.set(`${other}/undo/undo-9000.json`, 'x');
    expect(await undo.latest()).toBeNull();
  });

  it('a failed write rejects UNDO_WRITE_FAILED only, keeps the previous snapshot and leaves no partial file', async () => {
    await undo.write(1000, 'one');
    mockFlags.failWrite = true;
    expect(await code(undo.write(2000, 'two'))).toBe('UNDO_WRITE_FAILED');
    expect([...mockFs.keys()]).toEqual([`${base}/undo/undo-1000.json`]);
  });

  it('read refuses a URI from the other base, outside undo/ or with a non-snapshot name, with UNDO_READ_FAILED only', async () => {
    mockFs.set('file:///documents/SQLite/mathfacts.db', 'raw');
    mockFs.set(`${base}/undo/other.json`, 'x');
    mockFs.set(`${base}/exports/undo-5.json`, 'x');
    mockFs.set(`${other}/undo/undo-5.json`, 'x');
    const refused = [
      'file:///documents/SQLite/mathfacts.db',
      `${base}/undo/other.json`,
      `${base}/exports/undo-5.json`,
      `${base}/undo/../exports/undo-5.json`,
      `${base}/undo/sub/undo-5.json`,
      `${other}/undo/undo-5.json`,
      `${base}/undo/undo-6.json`,
    ];
    for (const uri of refused) expect(await code(undo.read({ uri, createdAt: 5 }))).toBe('UNDO_READ_FAILED');
  });

  it(`clear deletes everything in ${base}/undo/ only, is idempotent and never throws`, async () => {
    mockFs.set(`${other}/undo/undo-1.json`, 'kept');
    mockFs.set(`${base}/exports/a.json`, 'kept');
    await undo.write(1000, 'one');
    await undo.clear();
    expect([...mockFs.keys()].sort()).toEqual([`${base}/exports/a.json`, `${other}/undo/undo-1.json`].sort());
    expect(await undo.latest()).toBeNull();
    await expect(undo.clear()).resolves.toBeUndefined();
    await undo.write(1000, 'one');
    mockFlags.failDelete = true;
    await expect(undo.clear()).resolves.toBeUndefined();
  });
});

describe('undoFilesAdapter (the wired instance)', () => {
  it('uses the base for Platform.OS: <cache> on iOS, <documents> elsewhere', async () => {
    const f = await undoFilesAdapter.write(1000, 'one');
    const base = Platform.OS === 'ios' ? 'file:///cache' : 'file:///documents';
    expect(f.uri).toBe(`${base}/undo/undo-1000.json`);
  });
});

describe('documentPickerAdapter', () => {
  it('asks for one JSON file copied into the cache; null on cancel', async () => {
    expect(await documentPickerAdapter.pickJson()).toBeNull();
    expect(mockPickOptions).toMatchObject({ copyToCacheDirectory: true, multiple: false });
    mockPicked.result = { canceled: false, assets: [{ uri: 'file:///cache/DocumentPicker/x.json', name: 'Maya-private.json', size: 120 }] };
    const doc = await documentPickerAdapter.pickJson();
    expect(doc).toEqual({ uri: 'file:///cache/DocumentPicker/x.json', size: 120 });
    expect(JSON.stringify(doc)).not.toContain('Maya');
  });

  it('readText checks the size first: over the cap is RESTORE_TOO_LARGE without reading', async () => {
    mockFs.set('file:///cache/big.json', 'x');
    const r = await documentPickerAdapter.readText({ uri: 'file:///cache/big.json', size: 65 }, 64);
    expect(r).toEqual({ ok: false, reason: 'RESTORE_TOO_LARGE' });
    // No reported size: the size on disk decides.
    mockSizes.set('file:///cache/big.json', 65);
    expect(await documentPickerAdapter.readText({ uri: 'file:///cache/big.json', size: null }, 64)).toEqual({ ok: false, reason: 'RESTORE_TOO_LARGE' });
  });

  it('readText returns the text of a file at the cap', async () => {
    mockFs.set('file:///cache/ok.json', '{"a":1}');
    expect(await documentPickerAdapter.readText({ uri: 'file:///cache/ok.json', size: 7 }, 7)).toEqual({ ok: true, text: '{"a":1}' });
  });

  it('a lapsed grant is PERM_URI_REVOKED; an unreadable file RESTORE_READ_FAILED', async () => {
    expect(await code(documentPickerAdapter.readText({ uri: 'file:///cache/gone.json', size: 5 }, 64))).toBe('PERM_URI_REVOKED');
    expect(await code(documentPickerAdapter.readText({ uri: 'file:///cache/gone.json', size: null }, 64))).toBe('RESTORE_READ_FAILED');
  });

  it('discard deletes the cached copy, idempotently, and never throws', async () => {
    mockFs.set('file:///cache/x.json', 'x');
    await documentPickerAdapter.discard({ uri: 'file:///cache/x.json', size: 1 });
    expect(mockFs.size).toBe(0);
    await expect(documentPickerAdapter.discard({ uri: 'file:///cache/x.json', size: 1 })).resolves.toBeUndefined();
    mockFs.set('file:///cache/y.json', 'y');
    mockFlags.failDelete = true;
    await expect(documentPickerAdapter.discard({ uri: 'file:///cache/y.json', size: 1 })).resolves.toBeUndefined();
  });
});
