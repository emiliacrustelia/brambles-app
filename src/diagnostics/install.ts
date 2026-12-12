// Installs diagnostics at app start (PLAN §6.13), from app/_layout.tsx before anything renders:
// the log (lazy `diagnostics.db` in the cache directory), the recorder, the global error handler,
// Hermes rejection tracking, the log() recorder hook and the JS-side dev-in-production check.
// Idempotent and never throws. Changes here need the `human-reviewed` label (handlers).
import { Paths } from 'expo-file-system';
import { openDatabaseAsync, openDatabaseSync } from 'expo-sqlite';
import { expoDriver } from '@/db/client';
import { setLogRecorder } from '@/platform/log';
import { installGlobalHandler, installRejectionTracking, type ErrorUtilsLike, type HermesLike } from './capture';
import { currentJsFlags } from './environment';
import { createDiagnosticsLog, type DiagnosticsLog } from './log';
import { createDiagnostics, getDiagnostics, setDiagnostics, type Diagnostics } from './recorder';
import { detectJsFlags } from './selfCheck';
import { createSqliteStorage, createSyncSqliteStorage, DIAGNOSTICS_DB_NAME } from './sqliteStorage';

/** The cache directory as a plain path, as expo-sqlite's `directory` argument wants it. */
function cacheDirectory(): string {
  return decodeURI(Paths.cache.uri.replace(/^file:\/\//, '').replace(/\/+$/, ''));
}

/** Opens `diagnostics.db` now, so a fatal error can be written synchronously. Null on failure. */
function openSyncStorage() {
  try {
    return createSyncSqliteStorage(openDatabaseSync(DIAGNOSTICS_DB_NAME, undefined, cacheDirectory()));
  } catch {
    return null;
  }
}

export function createRealLog(): DiagnosticsLog {
  return createDiagnosticsLog({
    syncStorage: openSyncStorage(),
    storage: async () => {
      const db = await openDatabaseAsync(DIAGNOSTICS_DB_NAME, undefined, cacheDirectory());
      return createSqliteStorage(expoDriver(db));
    },
    now: () => Date.now(),
  });
}

interface RuntimeGlobals {
  ErrorUtils?: ErrorUtilsLike;
  HermesInternal?: HermesLike;
}

export function installDiagnostics(): Diagnostics | null {
  const existing = getDiagnostics();
  if (existing) return existing;
  try {
    const diag = createDiagnostics({ log: createRealLog(), now: () => Date.now() });
    setDiagnostics(diag);
    const g = globalThis as RuntimeGlobals;
    installGlobalHandler(diag, g.ErrorUtils);
    installRejectionTracking(diag, g.HermesInternal, { dev: typeof __DEV__ !== 'undefined' && __DEV__ });
    setLogRecorder((level, code, error) => {
      // An AppError that an adapter already recorded is the same event: recordError dedupes it.
      if (error) diag.recordError(error, { code: error.code, site: 'log', source: 'log', severity: level === 'warn' ? 'warning' : 'error' });
      else diag.recordCode(code, level === 'warn' ? 'warning' : 'error', 'log', { source: 'log' });
    });
    for (const f of detectJsFlags(currentJsFlags())) {
      diag.recordCode(f.code, 'error', 'selfcheck', { source: 'selfCheck' });
    }
    return diag;
  } catch {
    return null;
  }
}
