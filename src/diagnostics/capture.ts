// Capture points (PLAN §6.13). Every handler runs inside try/catch, so diagnostics never throw or
// block play. Hosts are injected so the hooks are tested without React Native.
import { AppError, isAppError, type ErrorCode } from '@/errors/codes';
import { getDiagnostics, type Diagnostics } from './recorder';

export interface ErrorUtilsLike {
  getGlobalHandler?(): ((error: unknown, isFatal?: boolean) => void) | undefined;
  setGlobalHandler(handler: (error: unknown, isFatal?: boolean) => void): void;
}

/**
 * Chains onto React Native's global handler. Records first, then calls the previous handler with
 * `isFatal` kept, so a fatal error still ends the app the way React Native intends. A throw in
 * recording never reaches the app. Returns a function that restores the previous handler.
 */
export function installGlobalHandler(diag: Diagnostics, errorUtils: ErrorUtilsLike | undefined): () => void {
  if (!errorUtils) return () => undefined;
  let previous: ((error: unknown, isFatal?: boolean) => void) | undefined;
  try {
    previous = errorUtils.getGlobalHandler?.();
  } catch {
    previous = undefined;
  }
  const handler = (error: unknown, isFatal?: boolean) => {
    try {
      diag.recordError(error, { code: 'JS_UNCAUGHT', site: 'global', source: 'global', fatal: isFatal === true });
    } catch {
      // Never reaches the app.
    }
    previous?.(error, isFatal);
  };
  try {
    errorUtils.setGlobalHandler(handler);
  } catch {
    return () => undefined;
  }
  return () => {
    try {
      if (previous) errorUtils.setGlobalHandler(previous);
    } catch {
      // Ignored.
    }
  };
}

/** The hook Hermes exposes: `HermesInternal.enablePromiseRejectionTracker(options)`. */
export interface HermesLike {
  enablePromiseRejectionTracker?(options: {
    allRejections: boolean;
    onUnhandled: (id: number, error: unknown) => void;
    onHandled?: (id: number) => void;
  }): void;
}

/**
 * Hermes promise-rejection tracking. React Native enables it only in development (for LogBox);
 * calling it again replaces that tracker, so the app installs it in release builds, or in
 * development when `force` is set. Returns false when the hook is missing.
 */
export function installRejectionTracking(diag: Diagnostics, hermes: HermesLike | undefined, opts: { dev: boolean; force?: boolean }): boolean {
  if (opts.dev && !opts.force) return false;
  if (typeof hermes?.enablePromiseRejectionTracker !== 'function') return false;
  try {
    hermes.enablePromiseRejectionTracker({
      allRejections: true,
      onUnhandled: (_id, error) => {
        try {
          diag.recordError(error, { code: 'JS_UNHANDLED_REJECTION', site: 'rejection', source: 'rejection' });
        } catch {
          // Never reaches the app.
        }
      },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * A production `invariant()`: records `ASSERTION_FAILED` instead of throwing, and returns the
 * condition so callers can fall back. In development builds it throws, to fail loudly.
 */
export function invariant(condition: unknown, site: string, dev: boolean = typeof __DEV__ !== 'undefined' && __DEV__): asserts condition {
  if (condition) return;
  if (dev) throw new AppError('ASSERTION_FAILED');
  try {
    getDiagnostics()?.recordCode('ASSERTION_FAILED', 'error', /^[a-z][a-z0-9._-]{0,31}$/.test(site) ? site : 'unknown', { source: 'invariant' });
  } catch {
    // Never throws in production.
  }
}

/**
 * Typed-error adapter (§6.7, §6.13): runs `fn` and records an `AppError` it throws, then rethrows
 * it unchanged. Anything that is not an `AppError` becomes `fallback`, so no driver message
 * travels on.
 */
export async function withTypedErrors<T>(site: string, fallback: ErrorCode, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const typed = isAppError(e) ? e : new AppError(fallback);
    getDiagnostics()?.recordError(typed, { code: typed.code, site, source: 'adapter' });
    throw typed;
  }
}
