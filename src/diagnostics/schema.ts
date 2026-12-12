// Fixed diagnostics event schema (PLAN §6.13 "Allowlist", A45). Everything stored or reported is
// built from these types by the scrubber; a field outside them cannot be stored. No child data,
// free text, paths, URIs, identifiers, locale, time zone or precise play times.
import type { ErrorClass, ErrorCode, WarningReason } from '@/errors/codes';

export const DIAGNOSTICS_SCHEMA_VERSION = 1;

/** §6.13 caps. */
export const MAX_EVENTS = 200;
export const MAX_LOG_BYTES = 256 * 1024;
export const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_FRAMES = 20;
export const FINGERPRINT_FRAMES = 5;

/** The taxonomy class, or `input` for expected user-input failures logged as warnings. */
export type EventKind = ErrorClass | 'input';
export type EventCode = ErrorCode | WarningReason;
export type Severity = 'warning' | 'error' | 'fatal';

export const EVENT_KINDS: readonly EventKind[] = ['io', 'permission', 'js', 'render', 'native', 'dev', 'input'];
export const SEVERITIES: readonly Severity[] = ['warning', 'error', 'fatal'];

/** Error class names kept as context; any other class is recorded as `Other`. */
export const ERROR_CLASS_NAMES = [
  'Error',
  'TypeError',
  'RangeError',
  'ReferenceError',
  'SyntaxError',
  'EvalError',
  'URIError',
  'AggregateError',
  'Other',
] as const;
export type ErrorClassName = (typeof ERROR_CLASS_NAMES)[number];

/** The closed set of capture-site constants (never caller text). */
export const SITES = [
  'global', 'rejection', 'route', 'root', 'repo', 'log', 'selfcheck', 'provenance', 'drift', 'marker',
  'metrickit', 'exitinfo', 'scrubber', 'startup', 'engine', 'session', 'storage', 'files', 'export', 'restore', 'unknown',
] as const;

/** The A38 permission and Info.plist vocabulary; anything else is not stored. */
export function isAllowlistName(v: string): boolean {
  return (
    /^android\.permission\.[A-Z][A-Z_]{1,60}$/.test(v) ||
    /^com\.(?:google\.android\.[a-z.]{1,40}|android\.vending)\.[A-Za-z]*[Pp]ermission\.[A-Z][A-Z_]{1,60}$/.test(v) ||
    /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*){1,5}\.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION$/.test(v) ||
    /^NS[A-Z][A-Za-z]{1,60}UsageDescription$/.test(v) ||
    v === 'UIBackgroundModes' ||
    v === 'CADisableMinimumFrameDuration' ||
    v === 'CADisableMinimumFrameDurationOnPhone'
  );
}

const SOURCES = ['global', 'rejection', 'boundary', 'adapter', 'invariant', 'selfCheck', 'metricKit', 'exitInfo', 'marker', 'log'];
const REASONS = ['crash', 'nativeCrash', 'anr', 'lowMemory', 'permissionChange', 'signaled', 'initFailure', 'hang', 'cpu', 'diskWrite', 'launch'];

/**
 * Enum and bucket context. Each key has a validator; a key or value outside this table is
 * dropped and counted. Values are short, fixed-vocabulary strings, never free text.
 */
export const CONTEXT_VALIDATORS: Readonly<Record<string, (v: string) => boolean>> = {
  /** `isFatal` of a global-handler error. */
  fatal: (v) => v === 'true' || v === 'false',
  /** A constant site string from the capturing code (`root`, `route`, `startup`, ...). */
  site: (v) => (SITES as readonly string[]).includes(v),
  source: (v) => SOURCES.includes(v),
  errorClass: (v) => (ERROR_CLASS_NAMES as readonly string[]).includes(v),
  /** Exit reason bucket from the platform parsers. */
  reason: (v) => REASONS.includes(v),
  /** Which provenance field disagreed with the native build. */
  mismatch: (v) => ['bundleId', 'gitSha', 'buildNumber', 'easBuildId', 'embeddedProvision'].includes(v),
  /** A permission name or Info.plist key outside the A38 allowlist. */
  permission: isAllowlistName,
};

export interface BuildInfo {
  readonly schemaVersion: number;
  readonly environment: 'development' | 'production';
  readonly appVersion: string;
  readonly buildNumber: string | null;
  readonly gitSha: string | null;
  readonly easBuildId: string | null;
}

export interface DeviceInfo {
  readonly platform: 'ios' | 'android' | 'other';
  /** `major.minor` only. */
  readonly osVersion: string | null;
  readonly deviceClass: {
    readonly formFactor: 'phone' | 'tablet' | 'other';
    readonly ramBucket: 'lt2gb' | '2to3gb' | '3to6gb' | 'gte6gb' | 'unknown';
  };
}

/** One stored event: same-fingerprint occurrences are merged into one row (§6.13). */
export interface DiagEvent {
  /** 16 lowercase hex characters. */
  readonly fingerprint: string;
  readonly kind: EventKind;
  readonly code: EventCode;
  readonly severity: Severity;
  /** At most 20 frames, `file.bundle:line:col`, file from a closed set; no function names. Empty for typed errors. */
  readonly frames: readonly string[];
  /** Route template without parameter values, e.g. `/child/[profileId]/results`; null if none. */
  readonly route: string | null;
  readonly context: Readonly<Record<string, string>>;
  /** Number of occurrences merged into this row. */
  readonly count: number;
  /** UTC, truncated to the minute: `2026-12-11T10:05Z`. */
  readonly firstSeen: string;
  readonly lastSeen: string;
}

/** What `src/diagnostics/log.ts` counts besides events. */
export interface DiagCounters {
  /** Events lost or kept only in memory because a write failed or memory was full. */
  readonly dropped: number;
  /** Fields the scrubber refused to store. */
  readonly scrubbed: number;
}

/** The parent-sent report (§6.13): exactly this JSON, previewed before sending. */
export interface DiagReport {
  readonly schemaVersion: number;
  /** UTC minute the report was built. */
  readonly generatedAt: string;
  readonly build: BuildInfo;
  readonly device: DeviceInfo;
  readonly counters: DiagCounters;
  readonly events: readonly DiagEvent[];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Epoch ms to the UTC minute, `YYYY-MM-DDTHH:mmZ`. */
export function utcMinute(epochMs: number): string {
  const d = new Date(epochMs);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}Z`;
}

/** Inverse of `utcMinute`; NaN when malformed. */
export function parseUtcMinute(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})Z$/.exec(s);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : NaN;
}
