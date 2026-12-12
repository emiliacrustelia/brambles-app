// Native diagnostics reader (PLAN §6.13, C8 v3), backed by the local `modules/diagnostics` module.
// The module is off unless the build's config plugin turned its flag on, and is missing in Expo Go,
// web and tests; in those cases this reader resolves null. The native result is untrusted: it is
// validated here into the C8 shape (anything malformed gives null or is dropped) and its records
// still go through the JS parsers and the scrubber (src/diagnostics/ingest.ts). Never throws.
// Changes here need the `human-reviewed` label.
import type { MathFactsDiagnosticsNative } from '../../modules/diagnostics';
import type { DiagnosticsReaderAdapter, NativeDiagnosticsSnapshot, NativeExitRecord } from './types';

const MAX_RECORDS = 20;
const MAX_RAW_LENGTH = 1_000_000;
const MAX_DRIFT = 50;
const MAX_NAME_LENGTH = 120;
const MAX_FIELD_LENGTH = 200;

export const noopDiagnosticsReader: DiagnosticsReaderAdapter = {
  async readNextLaunch() {
    return null;
  },
};

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function boundedString(v: unknown, max: number): string | null {
  return typeof v === 'string' && v.length <= max ? v : null;
}

/** null for absent or empty; undefined (invalid) for a non-string or an over-long value. */
function optionalString(v: unknown): string | null | undefined {
  if (v === null || v === undefined || v === '') return null;
  return boundedString(v, MAX_FIELD_LENGTH) ?? undefined;
}

/** Validates the native result into the C8 snapshot shape; null when its core shape is wrong. */
export function toSnapshot(value: unknown): NativeDiagnosticsSnapshot | null {
  if (!isObject(value)) return null;
  const p = value.provenance;
  if (!isObject(p)) return null;
  const bundleId = boundedString(p.bundleId, MAX_FIELD_LENGTH);
  const buildNumber = boundedString(p.buildNumber, MAX_FIELD_LENGTH);
  const gitSha = optionalString(p.gitSha);
  const easBuildId = optionalString(p.easBuildId);
  if (bundleId === null || buildNumber === null || gitSha === undefined || easBuildId === undefined) return null;
  if (typeof p.debuggable !== 'boolean' || typeof p.embeddedProvision !== 'boolean') return null;

  const records: NativeExitRecord[] = [];
  if (Array.isArray(value.records)) {
    for (const r of value.records.slice(0, MAX_RECORDS)) {
      if (!isObject(r)) continue;
      const raw = boundedString(r.raw, MAX_RAW_LENGTH);
      if (raw === null) continue;
      if (r.source === 'metricKit' || r.source === 'exitInfo') records.push({ source: r.source, raw });
    }
  }

  const permissionDrift: string[] = [];
  if (Array.isArray(value.permissionDrift)) {
    for (const name of value.permissionDrift.slice(0, MAX_DRIFT)) {
      const s = boundedString(name, MAX_NAME_LENGTH);
      if (s !== null && s.length > 0) permissionDrift.push(s);
    }
  }

  const clean = value.previousExitClean;
  return {
    records,
    previousExitClean: typeof clean === 'boolean' ? clean : null,
    permissionDrift,
    provenance: { bundleId, gitSha, buildNumber, easBuildId, debuggable: p.debuggable, embeddedProvision: p.embeddedProvision },
  };
}

export function createNativeDiagnosticsReader(native: MathFactsDiagnosticsNative | null): DiagnosticsReaderAdapter {
  if (native === null) return noopDiagnosticsReader;
  return {
    async readNextLaunch() {
      try {
        return toSnapshot(await native.readNextLaunch());
      } catch {
        return null;
      }
    },
  };
}

function loadNative(): MathFactsDiagnosticsNative | null {
  try {
    // Lazy, so tests and platforms without the module never touch native code at import.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { loadDiagnosticsNative } = require('../../modules/diagnostics') as typeof import('../../modules/diagnostics');
    return loadDiagnosticsNative();
  } catch {
    return null;
  }
}

export const diagnosticsReader: DiagnosticsReaderAdapter = createNativeDiagnosticsReader(loadNative());
