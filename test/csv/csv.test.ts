// CSV export hygiene (PLAN §7.5, §14.3, A43): formula neutralisation, RFC 4180 quoting, numeric
// columns exempt, cache-directory file deleted after sharing.
import { buildAttemptsCsv, attemptsFileName, CSV_BOM, CSV_COLUMNS, exportCsv } from '@/db/backup/exportCsv';
import { numberCell, textCell } from '@/db/backup/csvEscape';
import type { BackupRows, Game, Profile, StoredAttempt } from '@/db/types';
import { AppError } from '@/errors/codes';
import { FakeWallClock } from '../fakes/clock';
import { FakeShare } from '../fakes/platform';
import { attemptRecord } from '../contracts/repos.contract';
import { parseCsv } from './rfc4180';

const NOW = Date.UTC(2026, 11, 11, 9, 30, 15);

const HOSTILE = [
  '=1+1',
  '+SUM(A1)',
  '-2+3',
  '@SUM(1)',
  '\tTab',
  '\rCR',
  '\nLF',
  'a,b',
  'say "hi"',
  'two\nlines',
  '=HYPERLINK("http://x","y")',
  'Maya',
  '',
];
const needsPrefix = (s: string) => /^[=+\-@\t\r\n]/.test(s);

function rowsWith(nicknames: string[]): BackupRows {
  const profiles = nicknames.map((nickname, i) => ({ id: i + 1, nickname }) as unknown as Profile);
  const games = nicknames.map(
    (_, i) =>
      ({ id: i + 1, profileId: i + 1, mode: 'sprint', configKey: 'k', status: 'completed', startedAt: NOW }) as unknown as Game,
  );
  const attempts = nicknames.map(
    (_, i) =>
      ({ ...attemptRecord(1, { outcome: 'wrong', points: -1, givenAnswer: null }), id: i + 1, gameId: i + 1, profileId: i + 1, createdAt: NOW }) as StoredAttempt,
  );
  return { profiles, gameCards: [], games, attempts, settings: {} };
}

describe('textCell', () => {
  it.each(['=', '+', '-', '@', '\t', '\r', '\n'])('prefixes a cell starting with %j', (c) => {
    expect(textCell(`${c}x`).replace(/^"/, '').startsWith("'")).toBe(true);
  });
  it('leaves ordinary text alone and quotes only when needed', () => {
    expect(textCell('Maya')).toBe('Maya');
    expect(textCell('a,b')).toBe('"a,b"');
    expect(textCell('say "hi"')).toBe('"say ""hi"""');
    expect(textCell('x\ny')).toBe('"x\ny"');
    expect(textCell('')).toBe('');
  });
});

describe('numberCell', () => {
  it('never prefixes: -1 stays -1', () => {
    expect(numberCell(-1)).toBe('-1');
    expect(numberCell(0)).toBe('0');
    expect(numberCell(null)).toBe('');
  });
});

describe('buildAttemptsCsv', () => {
  it('reads back through an RFC 4180 parser: original text, prefixed with an apostrophe where needed', () => {
    const csv = buildAttemptsCsv(rowsWith(HOSTILE));
    expect(csv.startsWith(CSV_BOM)).toBe(true);
    const parsed = parseCsv(csv.slice(CSV_BOM.length));
    expect(parsed[0]).toEqual([...CSV_COLUMNS]);
    expect(parsed).toHaveLength(HOSTILE.length + 1);
    HOSTILE.forEach((nick, i) => {
      const row = parsed[i + 1];
      expect(row).toHaveLength(CSV_COLUMNS.length);
      expect(row[0]).toBe(needsPrefix(nick) ? `'${nick}` : nick);
    });
  });

  it('numeric columns are not prefixed (points -1) and a skipped answer is an empty cell', () => {
    const parsed = parseCsv(buildAttemptsCsv(rowsWith(['Maya'])).slice(CSV_BOM.length));
    const row = parsed[1];
    const col = (name: (typeof CSV_COLUMNS)[number]) => row[CSV_COLUMNS.indexOf(name)];
    expect(col('points')).toBe('-1');
    expect(col('given_answer')).toBe('');
    expect(col('problem')).toBe('7 × 8');
    expect(col('correct_answer')).toBe('56');
    expect(col('game_started_at')).toBe('2026-12-11T09:30:15Z');
    expect(col('response_ms')).toBe('1500');
    expect(col('seq')).toBe('1');
    expect(col('game_status')).toBe('completed');
  });

  it('has only the header when there are no attempts', () => {
    const parsed = parseCsv(buildAttemptsCsv({ ...rowsWith([]) }).slice(CSV_BOM.length));
    expect(parsed).toEqual([[...CSV_COLUMNS]]);
  });
});

describe('exportCsv', () => {
  function deps() {
    const wallClock = new FakeWallClock();
    wallClock.set(NOW);
    const share = new FakeShare();
    const repos = { backup: { readAll: async () => rowsWith(['=1+1']) } } as unknown as Parameters<typeof exportCsv>[0]['repos'];
    return { wallClock, share, repos };
  }

  it('writes under the cache folder, shares as text/csv and deletes the file after the sheet closes', async () => {
    const d = deps();
    let seen = '';
    d.share.shareFile = async (uri, o) => {
      seen = d.share.files.get(uri) ?? '';
      d.share.shared.push({ uri, ...o });
    };
    await exportCsv(d);
    expect(attemptsFileName(NOW)).toBe('mathfacts-attempts-2026-12-11.csv');
    expect(d.share.shared[0].uri).toBe('file:///cache/exports/mathfacts-attempts-2026-12-11.csv');
    expect(d.share.shared[0].mimeType).toBe('text/csv');
    expect(seen).toContain("'=1+1");
    expect(d.share.files.size).toBe(0);
  });

  it('deletes the file when sharing fails, and rejects with a code only', async () => {
    const d = deps();
    d.share.shareFile = async () => {
      throw new Error('boom =1+1');
    };
    const e = await exportCsv(d).then(() => null, (err: unknown) => err);
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).code).toBe('EXPORT_WRITE_FAILED');
    expect(d.share.files.size).toBe(0);
  });

  it('writes nothing when sharing is unavailable and still cleans up', async () => {
    const d = deps();
    d.share.available = false;
    await expect(exportCsv(d)).rejects.toMatchObject({ code: 'EXPORT_WRITE_FAILED' });
    expect(d.share.shared).toHaveLength(0);
    expect(d.share.files.size).toBe(0);
  });
});
