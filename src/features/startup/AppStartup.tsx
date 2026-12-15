// Root gate for the app (PLAN §8.2 Startup): runs the startup sequence (startup.ts) while the
// splash shows, then renders the routes inside <ServicesProvider>, or safe mode on a database
// failure. The splash hides only once the sequence and the fonts have settled.
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { openAppDatabase } from '@/db/client';
import { expectedProvenance, currentJsFlags } from '@/diagnostics/environment';
import { ingestNextLaunch } from '@/diagnostics/ingest';
import { getDiagnostics } from '@/diagnostics/recorder';
import type { WallClock } from '@/engine/ports';
import { appStateAdapter } from '@/platform/appState';
import { undoFilesAdapter } from '@/platform/undoFiles';
import { shareAdapter } from '@/platform/share';
import { systemWallClock } from '@/platform/wallClock';
import type { AppStateAdapter } from '@/platform/types';
import { useAppFonts } from '@/theme/fonts';
import { appVersion } from '../appVersion';
import { ServicesProvider } from '../services';
import type { SafeModeDeps } from './safeModeActions';
import { SafeMode } from './SafeMode';
import { runStartup, type OpenDatabase, type StartupResult } from './startup';

function hideSplash(): void {
  void SplashScreen.hideAsync().catch(() => undefined);
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

export interface AppStartupProps {
  readonly children: ReactNode;
  /** Injected in tests; the app uses the real database, AppState, wall clock and splash. */
  readonly openDatabase?: OpenDatabase;
  readonly appState?: AppStateAdapter;
  readonly wallClock?: WallClock;
  readonly onReady?: () => void;
  readonly sweepExports?: () => Promise<number>;
  /** Safe-mode adapters (A39, A43); the app uses the real share and undo-file adapters. */
  readonly safeMode?: Pick<SafeModeDeps, 'share' | 'undoFiles' | 'clearDiagnostics'>;
}

export function AppStartup({
  children,
  openDatabase,
  appState = appStateAdapter,
  wallClock = systemWallClock,
  onReady = hideSplash,
  sweepExports,
  safeMode,
}: AppStartupProps) {
  const [fontsLoaded, fontError] = useAppFonts();
  const fontsSettled = fontsLoaded || fontError !== null;
  const [fonts] = useState(deferred);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<StartupResult | null>(null);

  useEffect(() => {
    if (fontsSettled) fonts.resolve();
  }, [fontsSettled, fonts]);

  useEffect(() => {
    let live = true;
    let unbind: (() => void) | undefined;
    void runStartup({
      openDatabase: openDatabase ?? (() => openAppDatabase(wallClock)),
      waitForFonts: () => fonts.promise,
      wallClock,
      appState,
      sweepExports: sweepExports ?? shareAdapter.sweepExports,
      undoFiles: safeMode?.undoFiles ?? undoFilesAdapter,
      // Android's share chooser and document picker are separate activities (2026-12-13, A15).
      sheetsLeaveForeground: Platform.OS === 'android',
    }).then((r) => {
      if (r.ok) unbind = r.unbind;
      if (live) setResult(r);
      else unbind?.();
    });
    return () => {
      live = false;
      unbind?.();
    };
    // Runs once per attempt; the injected dependencies are fixed for the app's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const ready = result !== null && fontsSettled;
  useEffect(() => {
    if (ready) onReady();
  }, [ready, onReady]);

  // Native diagnostics (§6.13): read once the first render has happened, never in the way of play.
  const services = result !== null && result.ok ? result.services : null;
  useEffect(() => {
    const diag = getDiagnostics();
    if (!ready || !services || !diag) return;
    const flags = currentJsFlags();
    void ingestNextLaunch(services.platform.diagnostics, diag, {
      expectProduction: flags.expectProduction,
      expectStoreBuild: flags.expectStoreBuild,
      expected: expectedProvenance(),
    });
  }, [ready, services]);

  if (!ready) return null;
  const retry = () => {
    setResult(null);
    setAttempt((n) => n + 1);
  };
  if (!result.ok) {
    const open = openDatabase ?? (() => openAppDatabase(wallClock));
    const actions: SafeModeDeps = {
      recovery: result.recovery,
      share: safeMode?.share ?? shareAdapter,
      undoFiles: safeMode?.undoFiles ?? undoFilesAdapter,
      clearDiagnostics: safeMode?.clearDiagnostics ?? (async () => void (await getDiagnostics()?.log.clear())),
      wallClock,
      appVersion: appVersion(),
      openDatabase: open,
    };
    return <SafeMode code={result.code} onRetry={retry} actions={actions} />;
  }
  return <ServicesProvider services={result.services}>{children}</ServicesProvider>;
}
