// PLACEHOLDER for the app root providers (03b real repositories; deleted at merge).
// Screens call `getServices()`; the default is the in-memory fake, so the flow runs in a dev
// build without a database. `setServices` is the seam tests and the real root use.
import type { Repos } from '@/db/types';
import type { WallClock } from '@/engine/ports';
import { createAppStore, type AppStoreApi } from '@/state/appStore';
import { createInMemoryRepos } from '../../../test/fakes/repos';

export interface Services {
  readonly repos: Repos;
  readonly wallClock: WallClock;
  readonly appStore: AppStoreApi;
}

let current: Services | null = null;

export function createServices(repos?: Repos, wallClock: WallClock = { now: () => Date.now() }): Services {
  const r = repos ?? createInMemoryRepos({ wallClock });
  return { repos: r, wallClock, appStore: createAppStore({ wallClock, settings: r.settings }) };
}

export function getServices(): Services {
  current ??= createServices();
  return current;
}

export function setServices(next: Services | null): void {
  current = next;
}
