// The recorder: the one door into the diagnostics log (PLAN §6.13). Every capture point calls it.
// It scrubs, fingerprints and queues; it never throws, never logs (a log call here could loop)
// and never blocks play. An error object is recorded at most once.
import { isAppError, type ErrorCode, type WarningReason } from '@/errors/codes';
import type { DiagnosticsLog } from './log';
import type { ParsedNativeEvent } from './nativeParsers';
import { scrubEvent, type RawEvent } from './scrubber';
import type { Severity } from './schema';

export interface RecordOptions {
  /** Taxonomy code for untyped errors (`JS_UNCAUGHT`, `JS_UNHANDLED_REJECTION`, `RENDER_ERROR`). */
  readonly code: ErrorCode;
  /** Constant site string, `[a-z0-9._-]`. */
  readonly site: string;
  readonly source: 'global' | 'rejection' | 'boundary' | 'adapter' | 'invariant' | 'selfCheck' | 'log';
  /** Write to disk before returning (fatal errors, §6.13). */
  readonly sync?: boolean;
  readonly severity?: Severity;
  readonly fatal?: boolean;
  /** Route template or pathname (parameters are stripped by the scrubber). */
  readonly route?: string;
}

export interface Diagnostics {
  readonly log: DiagnosticsLog;
  /** Records a thrown value: an `AppError` by its code, anything else as an untyped error. */
  recordError(error: unknown, options: RecordOptions): void;
  /** Records a typed code (no error object), e.g. from a self-check or `log('error', code)`. */
  recordCode(
    code: ErrorCode | WarningReason,
    severity: Severity,
    site: string,
    context?: Readonly<Record<string, string>>,
    route?: string,
  ): void;
  /** Records the parsed events of a native record. */
  recordNative(event: ParsedNativeEvent): void;
}

function safeString(v: unknown): string | undefined {
  try {
    return String(v);
  } catch {
    return undefined;
  }
}

export function createDiagnostics(deps: { log: DiagnosticsLog; now: () => number }): Diagnostics {
  const seen = new WeakSet<object>();

  const submit = (raw: RawEvent, sync = false): void => {
    try {
      const { event, dropped } = scrubEvent(raw);
      if (sync) deps.log.addSync(event, dropped);
      else deps.log.add(event, dropped);
    } catch {
      // Diagnostics never throw.
    }
  };

  return {
    log: deps.log,
    recordError(error, o) {
      try {
        if (typeof error === 'object' && error !== null) {
          if (seen.has(error)) return;
          seen.add(error);
        }
        const context: Record<string, unknown> = { source: o.source };
        if (o.fatal !== undefined) context.fatal = o.fatal;
        if (isAppError(error)) {
          submit({
            code: error.code,
            severity: o.severity ?? (o.fatal ? 'fatal' : 'error'),
            now: deps.now(),
            typed: true,
            site: o.site,
            route: o.route,
            context,
          }, o.sync);
          return;
        }
        const e = typeof error === 'object' && error !== null ? (error as { stack?: unknown; name?: unknown }) : null;
        submit({
          code: o.code,
          severity: o.severity ?? (o.fatal ? 'fatal' : 'error'),
          now: deps.now(),
          site: o.site,
          errorClass: e && typeof e.name === 'string' ? e.name : undefined,
          stack: e ? e.stack : undefined,
          header: e ? safeString(error) : undefined,
          route: o.route,
          context,
        }, o.sync);
      } catch {
        // Diagnostics never throw.
      }
    },
    recordCode(code, severity, site, context, route) {
      submit({ code, severity, now: deps.now(), typed: true, site, route, context: { source: 'adapter', ...context } });
    },
    recordNative(event) {
      submit({ code: event.code, severity: event.severity, now: deps.now(), typed: true, site: event.context.source === 'metricKit' ? 'metrickit' : 'exitinfo', context: event.context });
    },
  };
}

let current: Diagnostics | null = null;

export function setDiagnostics(d: Diagnostics | null): void {
  current = d;
}

/** The installed recorder, or null before `installDiagnostics()` (and in most tests). */
export function getDiagnostics(): Diagnostics | null {
  return current;
}
