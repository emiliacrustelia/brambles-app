// The only logging entry point (PLAN §6.13, CLAUDE.md rule 5). Writes in development builds
// only, never in production. Callers pass a typed code and, at most, plain numbers or flags:
// never nicknames, answers, scores, free text or Error.message.

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogFields = Readonly<Record<string, number | boolean>>;

type Sink = (level: LogLevel, line: string) => void;

// no-console is switched off for this file only (eslint.config.mjs).
const consoleSink: Sink = (level, line) => {
  (level === 'debug' ? console.log : console[level])(line);
};

let sink: Sink = consoleSink;

function isDev(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__ === true;
}

export function log(level: LogLevel, code: string, fields?: LogFields): void {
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
