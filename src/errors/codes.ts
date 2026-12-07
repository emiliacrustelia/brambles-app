// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
//
// C9: typed error codes and AppError (PLAN §6.13, A45). The code is the fingerprint: an AppError
// carries its code and nothing else. No free text, no `Error.message` from below, no cause, no
// child data (nicknames, answers, scores, timings, IDs), ever (CLAUDE.md rule 5).

/** §6.13 taxonomy classes. */
export type ErrorClass = 'io' | 'permission' | 'js' | 'render' | 'native' | 'dev';

/**
 * Every error code and its class (§6.13 table). `DB_WRITE_FAILED` is the one addition to the
 * plan's example list: a write that fails for a reason other than a full disk.
 */
export const ERROR_CODES = {
  // I/O
  DB_OPEN_FAILED: 'io',
  DB_MIGRATION_FAILED: 'io',
  DB_WRITE_FULL: 'io',
  DB_WRITE_FAILED: 'io',
  DB_TX_ROLLBACK: 'io',
  DB_INTEGRITY: 'io',
  EXPORT_WRITE_FAILED: 'io',
  RESTORE_READ_FAILED: 'io',
  // Permission
  PERM_URI_REVOKED: 'permission',
  PERM_UNEXPECTED_REQUEST: 'permission',
  PERM_DRIFT: 'permission',
  PERM_KILLED: 'permission',
  // Uncaught JS
  JS_UNCAUGHT: 'js',
  JS_UNHANDLED_REJECTION: 'js',
  // React render (recorded with the route template)
  RENDER_ERROR: 'render',
  // Native crashes, ANRs, hangs (read on the next launch)
  NATIVE_CRASH: 'native',
  ANR: 'native',
  IOS_HANG: 'native',
  LOW_MEMORY_KILL: 'native',
  UNCLEAN_EXIT: 'native',
  // Dev errors in production
  DEV_FLAG_IN_PROD: 'dev',
  E2E_FLAG_IN_PROD: 'dev',
  DEV_CLIENT_IN_PROD: 'dev',
  DEBUGGABLE_IN_PROD: 'dev',
  PROVENANCE_MISMATCH: 'dev',
  ASSERTION_FAILED: 'dev',
} as const satisfies Record<string, ErrorClass>;

export type ErrorCode = keyof typeof ERROR_CODES;

/**
 * Reason codes for expected user-input failures, logged as warnings, not errors (§6.13):
 * restore validation failures (§7.5, §8.2 Data restore errors) and cancelled sheets.
 */
export const WARNING_REASONS = [
  'RESTORE_TOO_LARGE',
  'RESTORE_BAD_FORMAT',
  'RESTORE_NEWER_SCHEMA',
  'RESTORE_INVALID_ROWS',
  'PICKER_CANCELLED',
  'SHARE_CANCELLED',
] as const;

export type WarningReason = (typeof WARNING_REASONS)[number];

/** An error raised by the app's own code. `message` is the code itself; nothing else is kept. */
export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode) {
    super(code);
    this.name = 'AppError';
    this.code = code;
  }

  get errorClass(): ErrorClass {
    return ERROR_CODES[this.code];
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ERROR_CODES, value);
}
