// React Native AppState behind the C8 AppStateAdapter (PLAN §6.11). Used at the app root to lock
// the gate when the app leaves the foreground (A15); the play screen's pause binding (step 04)
// uses the same adapter. Changes here need the `human-reviewed` label.
import { AppState } from 'react-native';
import type { AppStateAdapter, AppStateStatus } from './types';

const KNOWN: readonly AppStateStatus[] = ['active', 'background', 'inactive', 'unknown', 'extension'];

function normalise(s: string | null | undefined): AppStateStatus {
  return KNOWN.find((k) => k === s) ?? 'unknown';
}

export const appStateAdapter: AppStateAdapter = {
  current: () => normalise(AppState.currentState),
  subscribe(listener) {
    const sub = AppState.addEventListener('change', (next) => listener(normalise(next)));
    return () => sub.remove();
  },
};
