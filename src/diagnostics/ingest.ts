// Next-launch ingestion (PLAN §6.13 "Native module"): the reader's raw records go through the JS
// parsers and the scrubber, never straight to the log. Run after the first render, inside
// try/catch; a missing module (null) or any failure records nothing and never reaches the app.
import { setProvenance } from './environment';
import { parseNativeRecords } from './nativeParsers';
import type { Diagnostics } from './recorder';
import { detectProvenance, type Expected } from './selfCheck';
import type { DiagnosticsReaderAdapter } from '@/platform/types';

const MAX_DRIFT_NAMES = 20;

export interface IngestOptions {
  readonly expectProduction: boolean;
  /** Production profile only: the embedded-provision check applies to store builds (§6.13). */
  readonly expectStoreBuild?: boolean;
  readonly expected: Expected;
}

/** Resolves with the number of events recorded. Never throws. */
export async function ingestNextLaunch(reader: DiagnosticsReaderAdapter, diag: Diagnostics, opts: IngestOptions): Promise<number> {
  try {
    const snapshot = await reader.readNextLaunch();
    if (snapshot === null) return 0;
    let n = 0;
    setProvenance(snapshot.provenance);

    const parsed = parseNativeRecords(snapshot.records);
    for (const e of parsed.events) {
      diag.recordNative(e);
      n += 1;
    }
    if (parsed.malformed > 0) diag.log.countScrubbed(parsed.malformed);

    if (snapshot.previousExitClean === false) {
      diag.recordCode('UNCLEAN_EXIT', 'error', 'marker', { source: 'marker' });
      n += 1;
    }
    for (const name of snapshot.permissionDrift.slice(0, MAX_DRIFT_NAMES)) {
      diag.recordCode('PERM_DRIFT', 'error', 'drift', { source: 'selfCheck', permission: name });
      n += 1;
    }
    for (const f of detectProvenance(opts.expectProduction, snapshot.provenance, opts.expected, opts.expectStoreBuild ?? false)) {
      diag.recordCode(f.code, 'error', 'provenance', { source: 'selfCheck', ...f.context });
      n += 1;
    }
    return n;
  } catch {
    return 0;
  }
}
