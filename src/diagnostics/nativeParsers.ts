// JS-side parsers for the raw next-launch records of `modules/diagnostics` (C8 v3, PLAN §6.13).
// The native module hands over untrusted JSON strings; these map them to C9 codes and a fixed
// context, and discard everything else (trace text, descriptions, process names, timestamps).
// Malformed input is dropped and counted, never thrown.
import type { ErrorCode } from '@/errors/codes';
import type { NativeExitRecord } from '@/platform/types';

export interface ParsedNativeEvent {
  readonly code: ErrorCode;
  readonly severity: 'error' | 'fatal';
  /** `source` and `reason` only (fixed vocabularies in schema.ts). */
  readonly context: { readonly source: 'metricKit' | 'exitInfo'; readonly reason: string };
}

export interface ParsedNative {
  readonly events: ParsedNativeEvent[];
  /** Records or entries that were malformed or of an unknown shape. */
  readonly malformed: number;
}

/** MXDiagnosticPayload keys to code. */
const METRICKIT: readonly (readonly [string, ErrorCode, string, ParsedNativeEvent['severity']])[] = [
  ['crashDiagnostics', 'NATIVE_CRASH', 'crash', 'fatal'],
  ['hangDiagnostics', 'IOS_HANG', 'hang', 'error'],
  ['cpuExceptionDiagnostics', 'IOS_CPU_EXCEPTION', 'cpu', 'error'],
  ['diskWriteExceptionDiagnostics', 'IOS_DISK_WRITE_EXCEPTION', 'diskWrite', 'error'],
  ['appLaunchDiagnostics', 'IOS_LAUNCH_DIAGNOSTIC', 'launch', 'error'],
];

/** Per-payload entry cap, so a hostile or buggy record cannot flood the log. */
const MAX_ENTRIES_PER_RECORD = 50;

function parseJson(raw: unknown): unknown {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 2_000_000) throw new Error('shape');
  return JSON.parse(raw);
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function parseMetricKit(raw: string): ParsedNative {
  const events: ParsedNativeEvent[] = [];
  let malformed = 0;
  let json: unknown;
  try {
    json = parseJson(raw);
  } catch {
    return { events, malformed: 1 };
  }
  if (!isObject(json)) return { events, malformed: 1 };
  let known = false;
  for (const [key, code, reason, severity] of METRICKIT) {
    const list = json[key];
    if (list === undefined) continue;
    known = true;
    if (!Array.isArray(list)) {
      malformed += 1;
      continue;
    }
    for (const entry of list.slice(0, MAX_ENTRIES_PER_RECORD)) {
      if (isObject(entry)) events.push({ code, severity, context: { source: 'metricKit', reason } });
      else malformed += 1;
    }
  }
  if (!known) malformed += 1;
  return { events, malformed };
}

/** ApplicationExitInfo reason constants (API 30+), by number and by name. */
const EXIT_REASONS: Readonly<Record<string, { code: ErrorCode; reason: string; severity: 'error' | 'fatal' } | null>> = {
  SIGNALED: { code: 'UNCLEAN_EXIT', reason: 'signaled', severity: 'error' },
  LOW_MEMORY: { code: 'LOW_MEMORY_KILL', reason: 'lowMemory', severity: 'error' },
  CRASH: { code: 'JAVA_CRASH', reason: 'crash', severity: 'fatal' },
  CRASH_NATIVE: { code: 'NATIVE_CRASH', reason: 'nativeCrash', severity: 'fatal' },
  ANR: { code: 'ANR', reason: 'anr', severity: 'error' },
  INITIALIZATION_FAILURE: { code: 'UNCLEAN_EXIT', reason: 'initFailure', severity: 'error' },
  PERMISSION_CHANGE: { code: 'PERM_KILLED', reason: 'permissionChange', severity: 'error' },
  // Ordinary exits: not problems.
  UNKNOWN: null,
  EXIT_SELF: null,
  EXCESSIVE_RESOURCE_USAGE: null,
  USER_REQUESTED: null,
  USER_STOPPED: null,
  DEPENDENCY_DIED: null,
  OTHER: null,
  FREEZER: null,
  PACKAGE_STATE_CHANGE: null,
  PACKAGE_UPDATED: null,
};

const EXIT_REASON_BY_NUMBER: Readonly<Record<number, string>> = {
  0: 'UNKNOWN', 1: 'EXIT_SELF', 2: 'SIGNALED', 3: 'LOW_MEMORY', 4: 'CRASH', 5: 'CRASH_NATIVE', 6: 'ANR',
  7: 'INITIALIZATION_FAILURE', 8: 'PERMISSION_CHANGE', 9: 'EXCESSIVE_RESOURCE_USAGE', 10: 'USER_REQUESTED',
  11: 'USER_STOPPED', 12: 'DEPENDENCY_DIED', 13: 'OTHER', 14: 'FREEZER', 15: 'PACKAGE_STATE_CHANGE', 16: 'PACKAGE_UPDATED',
};

function exitReasonName(v: unknown): string | null {
  if (typeof v === 'number') return EXIT_REASON_BY_NUMBER[v] ?? null;
  if (typeof v === 'string') {
    const name = v.replace(/^REASON_/, '').toUpperCase();
    return Object.prototype.hasOwnProperty.call(EXIT_REASONS, name) ? name : null;
  }
  return null;
}

/** One ApplicationExitInfo object, or an array of them. */
export function parseExitInfo(raw: string): ParsedNative {
  const events: ParsedNativeEvent[] = [];
  let malformed = 0;
  let json: unknown;
  try {
    json = parseJson(raw);
  } catch {
    return { events, malformed: 1 };
  }
  const entries = Array.isArray(json) ? json.slice(0, MAX_ENTRIES_PER_RECORD) : [json];
  for (const entry of entries) {
    if (!isObject(entry)) {
      malformed += 1;
      continue;
    }
    const name = exitReasonName(entry.reason);
    if (name === null) {
      malformed += 1;
      continue;
    }
    const mapped = EXIT_REASONS[name];
    if (mapped) events.push({ code: mapped.code, severity: mapped.severity, context: { source: 'exitInfo', reason: mapped.reason } });
  }
  return { events, malformed };
}

/** Parses every record of a snapshot. Never throws. */
export function parseNativeRecords(records: readonly NativeExitRecord[]): ParsedNative {
  const events: ParsedNativeEvent[] = [];
  let malformed = 0;
  for (const record of records) {
    let parsed: ParsedNative;
    try {
      if (record.source === 'metricKit') parsed = parseMetricKit(record.raw);
      else if (record.source === 'exitInfo') parsed = parseExitInfo(record.raw);
      else parsed = { events: [], malformed: 1 };
    } catch {
      parsed = { events: [], malformed: 1 };
    }
    events.push(...parsed.events);
    malformed += parsed.malformed;
  }
  return { events, malformed };
}
