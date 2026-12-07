// Contract C9 (PLAN §6.13): an AppError carries its code and nothing else.
import { AppError, ERROR_CODES, WARNING_REASONS, isAppError, isErrorCode, type ErrorCode } from './codes';

describe('AppError', () => {
  it('has the code as its whole message', () => {
    const e = new AppError('DB_WRITE_FULL');
    expect(e.message).toBe('DB_WRITE_FULL');
    expect(e.code).toBe('DB_WRITE_FULL');
    expect(e.name).toBe('AppError');
    expect(e.errorClass).toBe('io');
    expect(e).toBeInstanceOf(Error);
    expect(isAppError(e)).toBe(true);
    expect(isAppError(new Error('x'))).toBe(false);
  });

  it('keeps no other own fields (no cause, no free text)', () => {
    const e = new AppError('DB_INTEGRITY');
    expect(Object.keys(e).filter((k) => k !== 'code' && k !== 'name')).toEqual([]);
    expect((e as { cause?: unknown }).cause).toBeUndefined();
  });

  it('lists every §6.13 example code with its class', () => {
    const planned: Record<string, string> = {
      DB_OPEN_FAILED: 'io', DB_MIGRATION_FAILED: 'io', DB_WRITE_FULL: 'io', DB_TX_ROLLBACK: 'io',
      DB_INTEGRITY: 'io', EXPORT_WRITE_FAILED: 'io', RESTORE_READ_FAILED: 'io',
      PERM_URI_REVOKED: 'permission', PERM_UNEXPECTED_REQUEST: 'permission', PERM_DRIFT: 'permission',
      PERM_KILLED: 'permission', JS_UNCAUGHT: 'js', JS_UNHANDLED_REJECTION: 'js', RENDER_ERROR: 'render',
      NATIVE_CRASH: 'native', ANR: 'native', IOS_HANG: 'native', LOW_MEMORY_KILL: 'native',
      UNCLEAN_EXIT: 'native', DEV_FLAG_IN_PROD: 'dev', E2E_FLAG_IN_PROD: 'dev', DEV_CLIENT_IN_PROD: 'dev',
      DEBUGGABLE_IN_PROD: 'dev', PROVENANCE_MISMATCH: 'dev', ASSERTION_FAILED: 'dev',
    };
    for (const [code, cls] of Object.entries(planned)) {
      expect(isErrorCode(code)).toBe(true);
      expect(ERROR_CODES[code as ErrorCode]).toBe(cls);
    }
    expect(isErrorCode('toString')).toBe(false);
    expect(isErrorCode(42)).toBe(false);
  });

  it('keeps warning reasons distinct from error codes', () => {
    for (const r of WARNING_REASONS) expect(isErrorCode(r)).toBe(false);
  });
});
