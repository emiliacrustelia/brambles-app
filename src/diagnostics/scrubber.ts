// The scrubber (PLAN §6.13 "Allowlist", T11/T12): builds each event from the fixed schema and
// nothing else. It drops free text (including `Error.message`), paths, URIs and identifiers, and
// counts what it dropped. It never throws and never logs; inputs are `unknown` on purpose.
import { ERROR_CODES, isErrorCode, WARNING_REASONS, type ErrorCode } from '@/errors/codes';
import { typedFingerprint, untypedFingerprint } from './fingerprint';
import {
  CONTEXT_VALIDATORS,
  DIAGNOSTICS_SCHEMA_VERSION,
  ERROR_CLASS_NAMES,
  MAX_FRAMES,
  SEVERITIES,
  utcMinute,
  type BuildInfo,
  type DeviceInfo,
  type DiagEvent,
  type ErrorClassName,
  type EventCode,
  type EventKind,
  type Severity,
} from './schema';

/**
 * What a capture point hands over. Only the fields named here are read; any other own property is
 * dropped and counted (so `message`, `name`, `nickname` and the like never get through).
 */
export interface RawEvent {
  readonly code: unknown;
  readonly severity: unknown;
  /** Epoch ms; truncated to the UTC minute. */
  readonly now: number;
  /** Typed errors (an `AppError` code): fingerprint from kind + code + `site`, no frames kept. */
  readonly typed?: boolean;
  /** Constant site string of the capture point. */
  readonly site?: unknown;
  /** Untyped JS errors: the constructor/`name` of the error, mapped to a fixed list. */
  readonly errorClass?: unknown;
  /** `Error.stack`; only well-formed bundle frames survive, header lines are dropped. */
  readonly stack?: unknown;
  /** A pathname or route template; parameters and unknown segments are replaced. */
  readonly route?: unknown;
  readonly context?: Readonly<Record<string, unknown>>;
  readonly [extra: string]: unknown;
}

export interface ScrubResult {
  readonly event: DiagEvent;
  /** Fields and lines refused: free text, paths, URIs, unknown keys. */
  readonly dropped: number;
}

const ALLOWED_KEYS = new Set(['code', 'severity', 'now', 'typed', 'site', 'errorClass', 'stack', 'route', 'context']);

/** Route segments that may appear literally in a template; anything else becomes `[param]`. */
export const ROUTE_SEGMENTS: ReadonlySet<string> = new Set([
  'child', 'parent', 'play', 'gate', 'welcome', 'progress', 'results', 'themes', 'settings', 'data',
  'privacy', 'profiles', 'new', 'setup', 'diagnostics', 'index', 'fact-maps', 'history', 'practice',
  'sprint', 'countdown', 'versus', 'review',
]);

const DYNAMIC_SEGMENT = /^\[(\.\.\.)?[A-Za-z][A-Za-z0-9]{0,24}\]$/;
const GROUP_SEGMENT = /^\([a-z][a-z0-9-]{0,24}\)$/;

/** `/child/12/results?x=1` becomes `/child/[param]/results`. Returns the template and a drop count. */
export function routeTemplate(route: unknown): { template: string | null; dropped: number } {
  if (typeof route !== 'string' || route.length === 0) return { template: null, dropped: route === undefined || route === null ? 0 : 1 };
  let dropped = 0;
  const path = route.split(/[?#]/, 1)[0];
  if (path.length !== route.length) dropped += 1;
  const out: string[] = [];
  for (const seg of path.split('/')) {
    if (seg === '') continue;
    if (GROUP_SEGMENT.test(seg)) continue;
    if (ROUTE_SEGMENTS.has(seg) || DYNAMIC_SEGMENT.test(seg)) {
      out.push(seg);
    } else {
      out.push('[param]');
      dropped += 1;
    }
    if (out.length >= 8) break;
  }
  return { template: '/' + out.join('/'), dropped };
}

const FN_NAME = /^[A-Za-z_$][\w$.<>]{0,59}(?: [A-Za-z_$][\w$.<>]{0,29})?$/;
const BUNDLE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.(?:bundle|js|hbc)$/;
// "at fn (loc)" or "at loc" (Hermes, V8) and "fn@loc" (JavaScriptCore).
const AT_FRAME = /^\s*at\s+(?:(.+?)\s+\((.*)\)|(.*?))\s*$/;
const AT_SIGN_FRAME = /^([^@\s]*)@(.+)$/;
const LOCATION = /^(?:address at )?(.*?):(\d{1,9})(?::(\d{1,9}))?$/;

function parseFrame(line: string): { frame: string | null; stripped: boolean } {
  let fn: string | undefined;
  let loc: string | undefined;
  const at = AT_FRAME.exec(line);
  if (at) {
    fn = at[1] ?? undefined;
    loc = at[2] ?? at[3];
  } else {
    const sign = AT_SIGN_FRAME.exec(line.trim());
    if (sign) {
      fn = sign[1];
      loc = sign[2];
    }
  }
  if (loc === undefined) return { frame: null, stripped: false };
  const m = LOCATION.exec(loc.trim());
  if (!m) return { frame: null, stripped: false };
  const full = m[1];
  const withoutQuery = full.split('?', 1)[0];
  const base = withoutQuery.slice(withoutQuery.lastIndexOf('/') + 1);
  if (!BUNDLE_FILE.test(base)) return { frame: null, stripped: false };
  const stripped = withoutQuery !== base;
  const name = fn !== undefined && FN_NAME.test(fn) ? fn : 'anonymous';
  return { frame: `${name}@${base}:${m[2]}${m[3] !== undefined ? `:${m[3]}` : ''}`, stripped };
}

/** Bundle-relative frames from an `Error.stack`. Everything else is dropped and counted. */
export function scrubStack(stack: unknown): { frames: string[]; dropped: number } {
  if (typeof stack !== 'string') return { frames: [], dropped: stack === undefined || stack === null ? 0 : 1 };
  const frames: string[] = [];
  let dropped = 0;
  const lines = stack.split(/\r?\n/);
  for (const line of lines.slice(0, 400)) {
    if (line.trim() === '') continue;
    const { frame, stripped } = parseFrame(line);
    if (frame === null) {
      dropped += 1;
      continue;
    }
    if (stripped) dropped += 1;
    if (frames.length < MAX_FRAMES) frames.push(frame);
    else dropped += 1;
  }
  if (lines.length > 400) dropped += 1;
  return { frames, dropped };
}

export function errorClassName(value: unknown): ErrorClassName {
  return typeof value === 'string' && (ERROR_CLASS_NAMES as readonly string[]).includes(value)
    ? (value as ErrorClassName)
    : 'Other';
}

function kindOf(code: EventCode): EventKind {
  return isErrorCode(code) ? ERROR_CODES[code] : 'input';
}

function validSeverity(v: unknown): v is Severity {
  return typeof v === 'string' && (SEVERITIES as readonly string[]).includes(v);
}

function validCode(v: unknown): v is EventCode {
  return isErrorCode(v) || (typeof v === 'string' && (WARNING_REASONS as readonly string[]).includes(v));
}

/** Builds an event from allowed fields only. Never throws. */
export function scrubEvent(raw: RawEvent): ScrubResult {
  let dropped = 0;
  try {
    for (const key of Object.keys(raw)) if (!ALLOWED_KEYS.has(key)) dropped += 1;

    let code: EventCode;
    if (validCode(raw.code)) code = raw.code;
    else {
      code = 'ASSERTION_FAILED';
      dropped += 1;
    }
    let severity: Severity;
    if (validSeverity(raw.severity)) severity = raw.severity;
    else {
      severity = 'error';
      dropped += 1;
    }
    const kind = kindOf(code);

    const context: Record<string, string> = {};
    if (raw.context && typeof raw.context === 'object') {
      for (const [k, v] of Object.entries(raw.context)) {
        const validator = Object.prototype.hasOwnProperty.call(CONTEXT_VALIDATORS, k) ? CONTEXT_VALIDATORS[k] : undefined;
        const value = typeof v === 'boolean' ? String(v) : v;
        if (validator && typeof value === 'string' && validator(value)) context[k] = value;
        else dropped += 1;
      }
    }

    let site = 'unknown';
    if (typeof raw.site === 'string' && CONTEXT_VALIDATORS.site(raw.site)) site = raw.site;
    else if (raw.site !== undefined) dropped += 1;
    if (raw.typed === true) context.site = site;

    let frames: string[] = [];
    if (raw.typed === true) {
      if (raw.stack !== undefined) dropped += 1; // typed errors keep their code only
    } else {
      const s = scrubStack(raw.stack);
      frames = s.frames;
      dropped += s.dropped;
    }
    const errorClass = errorClassName(raw.errorClass);
    if (raw.typed !== true) context.errorClass = errorClass;

    const r = routeTemplate(raw.route);
    dropped += r.dropped;

    const minute = utcMinute(Number.isFinite(raw.now) ? raw.now : 0);
    const fingerprint =
      raw.typed === true ? typedFingerprint(kind, code, site) : untypedFingerprint(kind, errorClass, frames);
    return {
      event: { fingerprint, kind, code, severity, frames, route: r.template, context, count: 1, firstSeen: minute, lastSeen: minute },
      dropped,
    };
  } catch {
    const minute = utcMinute(0);
    const code: ErrorCode = 'ASSERTION_FAILED';
    return {
      event: {
        fingerprint: typedFingerprint('dev', code, 'scrubber'),
        kind: 'dev',
        code,
        severity: 'error',
        frames: [],
        route: null,
        context: {},
        count: 1,
        firstSeen: minute,
        lastSeen: minute,
      },
      dropped: dropped + 1,
    };
  }
}

const VERSION = /^\d{1,4}(?:\.\d{1,4}){0,3}(?:[-+][0-9A-Za-z.-]{1,20})?$/;
const SHA = /^[0-9a-f]{7,40}$/;
const BUILD_ID = /^[0-9A-Za-z-]{6,64}$/;
const BUILD_NUMBER = /^[0-9A-Za-z.]{1,16}$/;

function pick(v: unknown, re: RegExp): string | null {
  return typeof v === 'string' && re.test(v) ? v : null;
}

export function scrubBuild(raw: {
  environment: unknown;
  appVersion: unknown;
  buildNumber?: unknown;
  gitSha?: unknown;
  easBuildId?: unknown;
}): BuildInfo {
  return {
    schemaVersion: DIAGNOSTICS_SCHEMA_VERSION,
    environment: raw.environment === 'development' ? 'development' : 'production',
    appVersion: pick(raw.appVersion, VERSION) ?? '0.0.0',
    buildNumber: pick(raw.buildNumber, BUILD_NUMBER),
    gitSha: pick(raw.gitSha, SHA),
    easBuildId: pick(raw.easBuildId, BUILD_ID),
  };
}

export function scrubDevice(raw: {
  platform: unknown;
  osVersion?: unknown;
  formFactor?: unknown;
  ramBytes?: unknown;
}): DeviceInfo {
  const platform = raw.platform === 'ios' || raw.platform === 'android' ? raw.platform : 'other';
  const os = typeof raw.osVersion === 'string' || typeof raw.osVersion === 'number' ? String(raw.osVersion) : '';
  const m = /^(\d{1,3})(?:\.(\d{1,3}))?/.exec(os);
  const osVersion = m ? `${m[1]}.${m[2] ?? '0'}` : null;
  const formFactor = raw.formFactor === 'phone' || raw.formFactor === 'tablet' ? raw.formFactor : 'other';
  const gb = typeof raw.ramBytes === 'number' && raw.ramBytes > 0 ? raw.ramBytes / 1024 ** 3 : null;
  const ramBucket = gb === null ? 'unknown' : gb < 2 ? 'lt2gb' : gb < 3 ? '2to3gb' : gb < 6 ? '3to6gb' : 'gte6gb';
  return { platform, osVersion, deviceClass: { formFactor, ramBucket } };
}
