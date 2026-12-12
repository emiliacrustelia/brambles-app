// The parent-sent report (PLAN §6.13, A43): the scrubbed log as one JSON document, previewed in
// full on the Diagnostics screen, written to the cache directory, shared through the OS share
// sheet, and deleted when the sheet closes (also when sharing fails). The app sends nothing itself.
import { AppError, isAppError } from '@/errors/codes';
import type { ShareAdapter } from '@/platform/types';
import type { Diagnostics } from './recorder';
import { DIAGNOSTICS_SCHEMA_VERSION, utcMinute, type BuildInfo, type DeviceInfo, type DiagReport } from './schema';

export const REPORT_MIME_TYPE = 'application/json';

/** `mathfacts-diagnostics-YYYY-MM-DD.json` (UTC date). */
export function reportFileName(epochMs: number): string {
  return `mathfacts-diagnostics-${new Date(epochMs).toISOString().slice(0, 10)}.json`;
}

export async function buildReport(diag: Diagnostics, now: number, build: BuildInfo, device: DeviceInfo): Promise<DiagReport> {
  const { events, counters } = await diag.log.snapshot();
  return { schemaVersion: DIAGNOSTICS_SCHEMA_VERSION, generatedAt: utcMinute(now), build, device, counters, events };
}

/** The exact text that is previewed and, if the parent chooses, shared. */
export function reportJson(report: DiagReport): string {
  return JSON.stringify(report, null, 2);
}

/**
 * Writes `payload` to the cache directory and opens the share sheet. Resolves when the sheet has
 * closed and the file is deleted. Rejects with a code only (`EXPORT_WRITE_FAILED`); the file is
 * deleted in every case.
 */
export async function sendReport(share: ShareAdapter, payload: string, now: number, dialogTitle?: string): Promise<void> {
  const uri = await share.writeExportFile(reportFileName(now), payload);
  try {
    if (!(await share.isAvailable())) throw new AppError('EXPORT_WRITE_FAILED');
    await share.shareFile(uri, { mimeType: REPORT_MIME_TYPE, dialogTitle });
  } catch (e) {
    throw isAppError(e) ? e : new AppError('EXPORT_WRITE_FAILED');
  } finally {
    await share.deleteExportFile(uri).catch(() => undefined);
  }
}
