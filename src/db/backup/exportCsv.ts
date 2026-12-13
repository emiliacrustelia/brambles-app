// CSV export (PLAN §7.5, A43): one row per attempt with the game context repeated. Same hygiene as
// the JSON export: a consistent snapshot, the file written to the cache directory, the share sheet
// opened, the file deleted when it closes (also when sharing fails). Errors carry codes only.
import type { WallClock } from '@/engine/ports';
import type { Op } from '@/engine/game/types';
import { AppError, isAppError } from '@/errors/codes';
import type { ShareAdapter } from '@/platform/types';
import type { BackupRows, Repos } from '../types';
import { csvRecord, numberCell, textCell } from './csvEscape';
import { isoSeconds } from './snapshot';

export const CSV_MIME_TYPE = 'text/csv';

/** Marks the file as UTF-8 so spreadsheets show "×" and "−" correctly. */
export const CSV_BOM = '﻿';

export const CSV_COLUMNS = [
  'profile',
  'game_id',
  'game_started_at',
  'mode',
  'config_key',
  'game_status',
  'seq',
  'problem',
  'correct_answer',
  'given_answer',
  'outcome',
  'points',
  'response_ms',
] as const;

const OP_SYMBOL: Record<Op, string> = { add: '+', sub: '−', mul: '×', div: '÷' };

/** `mathfacts-attempts-YYYY-MM-DD.csv` (UTC date). */
export function attemptsFileName(epochMs: number): string {
  return `mathfacts-attempts-${new Date(epochMs).toISOString().slice(0, 10)}.csv`;
}

/** The whole file text for one snapshot: header, then one record per attempt in id order. */
export function buildAttemptsCsv(rows: BackupRows): string {
  const nickname = new Map(rows.profiles.map((p) => [p.id, p.nickname]));
  const games = new Map(rows.games.map((g) => [g.id, g]));
  let out = CSV_BOM + csvRecord([...CSV_COLUMNS]);
  for (const a of rows.attempts) {
    const g = games.get(a.gameId);
    if (!g) continue; // cannot happen (foreign key); never emit a row without its game
    out += csvRecord([
      textCell(nickname.get(g.profileId) ?? ''),
      numberCell(g.id),
      textCell(isoSeconds(g.startedAt)),
      textCell(g.mode),
      textCell(g.configKey),
      textCell(g.status),
      numberCell(a.seq),
      textCell(`${a.leftOperand} ${OP_SYMBOL[a.op]} ${a.rightOperand}`),
      numberCell(a.correctAnswer),
      numberCell(a.givenAnswer),
      textCell(a.outcome),
      numberCell(a.points),
      numberCell(a.responseMs),
    ]);
  }
  return out;
}

export interface ExportCsvDeps {
  readonly repos: Pick<Repos, 'backup'>;
  readonly share: ShareAdapter;
  readonly wallClock: WallClock;
  readonly dialogTitle?: string;
}

/**
 * Resolves when the share sheet has closed and the file is deleted. Rejects with a code only:
 * `DB_WRITE_FAILED` (read), `EXPORT_WRITE_FAILED` (write, or no sharing available) or the
 * adapter's own code.
 */
export async function exportCsv(deps: ExportCsvDeps): Promise<void> {
  const now = deps.wallClock.now();
  const rows = await deps.repos.backup.readAll();
  const uri = await deps.share.writeExportFile(attemptsFileName(now), buildAttemptsCsv(rows));
  try {
    if (!(await deps.share.isAvailable())) throw new AppError('EXPORT_WRITE_FAILED');
    await deps.share.shareFile(uri, { mimeType: CSV_MIME_TYPE, dialogTitle: deps.dialogTitle });
  } catch (e) {
    throw isAppError(e) ? e : new AppError('EXPORT_WRITE_FAILED');
  } finally {
    await deps.share.deleteExportFile(uri).catch(() => undefined);
  }
}
