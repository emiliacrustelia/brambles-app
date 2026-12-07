// App services (PLAN §6.5, §6.7): the repositories, the wall clock and the AppStore, built once at
// startup from the real database (app/_layout.tsx) and handed to screens through context. Tests
// wrap screens in <ServicesProvider> with repositories of their choice (test/fakes or
// better-sqlite3); app code never imports test/.
import { createContext, useContext, type ReactNode } from 'react';
import type { Repos } from '@/db/types';
import type { WallClock } from '@/engine/ports';
import { AppError } from '@/errors/codes';
import { createAppStore, type AppStoreApi } from '@/state/appStore';

export interface Services {
  readonly repos: Repos;
  readonly wallClock: WallClock;
  readonly appStore: AppStoreApi;
}

export function createServices(repos: Repos, wallClock: WallClock): Services {
  return { repos, wallClock, appStore: createAppStore({ wallClock, settings: repos.settings }) };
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
