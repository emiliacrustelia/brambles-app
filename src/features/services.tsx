// App services (PLAN §6.5, §6.7): the repositories, the wall clock, the AppStore, the play
// platform adapters and the live-game SessionStore, built once at startup from the real database
// (app/_layout.tsx) and handed to screens through context. Tests wrap screens in
// <ServicesProvider> with repositories and adapters of their choice (test/fakes or
// better-sqlite3); app code never imports test/.
import { createContext, useContext, type ReactNode } from 'react';
import type { Repos } from '@/db/types';
import type { EngineDeps } from '@/engine/game/types';
import type { WallClock } from '@/engine/ports';
import { AppError } from '@/errors/codes';
import { playPlatform, type PlayPlatform } from '@/platform';
import { createAppStore, type AppStoreApi } from '@/state/appStore';
import { createSessionStore, type SessionStoreApi } from '@/state/sessionStore';

export interface Services {
  readonly repos: Repos;
  readonly wallClock: WallClock;
  readonly appStore: AppStoreApi;
  readonly platform: PlayPlatform;
  readonly session: SessionStoreApi;
}

/**
 * `platform` defaults to the real adapters with the given wall clock; `engine` carries the
 * Versus NPC model (§5).
 */
export function createServices(
  repos: Repos,
  wallClock: WallClock,
  platform: PlayPlatform = { ...playPlatform, wallClock },
  engine?: EngineDeps,
): Services {
  const appStore = createAppStore({ wallClock, settings: repos.settings });
  return {
    repos,
    wallClock,
    appStore,
    platform: withSheetWindows(platform, appStore),
    session: createSessionStore({ clock: platform.clock, repos, haptics: platform.haptics, sound: platform.sound, engine }),
  };
}

/**
 * The two adapter calls that show an OS sheet run as external-sheet windows (C6 v2, developer
 * decision 2026-12-13, A15): on Android the share chooser and the document picker are separate
 * activities, and the gate must not lock while the app's own sheet is showing. Wrapped here, once,
 * so every screen that shares or picks through `useServices().platform` is covered. Every other
 * method delegates to the injected adapter unchanged. Safe mode uses its own adapters and store
 * and has no AppState binding, so it needs no wrapping.
 */
function withSheetWindows(platform: PlayPlatform, appStore: AppStoreApi): PlayPlatform {
  const { share, documentPicker } = platform;
  const sheet = <T,>(run: () => Promise<T>) => appStore.getState().withExternalSheet(run);
  return {
    ...platform,
    share: {
      isAvailable: () => share.isAvailable(),
      shareFile: (uri, options) => sheet(() => share.shareFile(uri, options)),
      writeExportFile: (fileName, contents) => share.writeExportFile(fileName, contents),
      copyExportFile: (sourceUri, fileName) => share.copyExportFile(sourceUri, fileName),
      deleteExportFile: (uri) => share.deleteExportFile(uri),
      sweepExports: () => share.sweepExports(),
    },
    documentPicker: {
      pickJson: () => sheet(() => documentPicker.pickJson()),
      readText: (doc, maxBytes) => documentPicker.readText(doc, maxBytes),
      discard: (doc) => documentPicker.discard(doc),
    },
  };
}

const ServicesContext = createContext<Services | null>(null);

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

/** The services built at startup. Screens render only after startup succeeded. */
export function useServices(): Services {
  const s = useContext(ServicesContext);
  if (s === null) throw new AppError('ASSERTION_FAILED');
  return s;
}
