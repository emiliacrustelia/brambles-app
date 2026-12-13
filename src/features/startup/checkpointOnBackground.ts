// WAL checkpoint when the app goes to the background (PLAN §6.7, A44): an OS backup taken while
// the app is away then holds a complete database file. Failures are logged by code only; a busy
// reader (false) is not an error, the next background tries again.
import type { Repos } from '@/db/types';
import { isAppError } from '@/errors/codes';
import { log } from '@/platform/log';
import type { AppStateAdapter } from '@/platform/types';

/** Returns the unsubscribe. */
export function bindCheckpointToAppState(repos: Pick<Repos, 'backup'>, appState: AppStateAdapter): () => void {
  return appState.subscribe((next) => {
    if (next !== 'background') return;
    repos.backup.checkpoint().catch((e: unknown) => log('warn', isAppError(e) ? e : 'DB_CHECKPOINT_FAILED'));
  });
}
