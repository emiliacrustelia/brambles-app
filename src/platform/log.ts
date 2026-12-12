// The only logging entry point (PLAN §6.13, CLAUDE.md rule 5). Writes in development builds
// only, never in production. Callers pass a typed code and, at most, plain numbers or flags:
// never nicknames, answers, scores, free text or Error.message.
//
// 'warn' and 'error' take only a typed code (C9 ErrorCode or WarningReason) and are also routed to
// the diagnostics recorder in every build, including production (PLAN §6.13). The recorder is
// registered by src/diagnostics/install.ts; this file does not import it.
import type { ErrorCode, WarningReason } from '@/errors/codes';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogFields = Readonly<Record<string, number | boolean>>;

type Sink = (level: LogLevel, line: string) => void;

// no-console is switched off for this file only (eslint.config.mjs).
const consoleSink: Sink = (level, line) => {
  (level === 'debug' ? console.log : console[level])(line);
};

let sink: Sink = consoleSink;

/** Receives every 'warn' and 'error' call. Must not throw; a throw is swallowed. */
export type LogRecorder = (level: 'warn' | 'error', code: ErrorCode | WarningReason) => void;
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

export function log(level: 'warn' | 'error', code: ErrorCode | WarningReason, fields?: LogFields): void;
export function log(level: 'debug' | 'info', code: string, fields?: LogFields): void;
export function log(level: LogLevel, code: string, fields?: LogFields): void {
  if (level === 'warn' || level === 'error') {
    try {
      recorder?.(level, code as ErrorCode | WarningReason);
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
