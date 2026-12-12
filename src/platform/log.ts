// The only logging entry point (PLAN §6.13, CLAUDE.md rule 5). Writes in development builds
// only, never in production. Callers pass a typed code and, at most, plain numbers or flags:
// never nicknames, answers, scores, free text or Error.message.
//
// 'warn' and 'error' take only a typed code (C9 ErrorCode or WarningReason) and are also routed to
// the diagnostics recorder in every build, including production (PLAN §6.13). The recorder is
// registered by src/diagnostics/install.ts; this file does not import it.
import { isAppError, type AppError, type ErrorCode, type WarningReason } from '@/errors/codes';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogFields = Readonly<Record<string, number | boolean>>;

type Sink = (level: LogLevel, line: string) => void;

// no-console is switched off for this file only (eslint.config.mjs).
const consoleSink: Sink = (level, line) => {
  (level === 'debug' ? console.log : console[level])(line);
};

let sink: Sink = consoleSink;

/** Receives every 'warn' and 'error' call. Must not throw; a throw is swallowed. */
/** `error` is the AppError when the caller passed one, so the recorder can dedupe it. */
export type LogRecorder = (level: 'warn' | 'error', code: ErrorCode | WarningReason, error?: AppError) => void;
let recorder: LogRecorder | null = null;

/** Registers (or clears) the diagnostics recorder. Returns a function that clears it. */
export function setLogRecorder(next: LogRecorder | null): () => void {
  recorder = next;
  return () => {
    if (recorder === next) recorder = null;
  };
}

function isDev(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__ === true;
}

export function log(level: 'warn' | 'error', code: ErrorCode | WarningReason | AppError, fields?: LogFields): void;
export function log(level: 'debug' | 'info', code: string, fields?: LogFields): void;
export function log(level: LogLevel, codeOrError: string | AppError, fields?: LogFields): void {
  const error = isAppError(codeOrError) ? codeOrError : undefined;
  const code = error ? error.code : (codeOrError as string);
  if (level === 'warn' || level === 'error') {
    try {
      recorder?.(level, code as ErrorCode | WarningReason, error);
    } catch {
      // Diagnostics never throw into the caller.
    }
  }
  if (!isDev()) return;
  const extra = fields
    ? ' ' +
      Object.entries(fields)
        .map(([k, v]) => `${k}=${String(v)}`)
        .join(' ')
    : '';
  sink(level, `[${code}]${extra}`);
}

/** Test seam: route log output somewhere else. Returns a function that restores the default. */
export function setLogSink(next: Sink): () => void {
  sink = next;
  return () => {
    sink = consoleSink;
  };
}
