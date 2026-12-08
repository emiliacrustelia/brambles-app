// Small text helpers for history rows (PLAN §8.2).
import type { RecordState } from '@/db/types';
import type { VersusResult } from '@/engine/game/types';
import { en } from '@/i18n/en';

/** A record marker with a symbol, so it is never colour alone. Null when the game set no record. */
export function recordMarker(state: RecordState): string | null {
  return state === 'new_record' ? `★ ${en.progress.newRecordMarker}` : null;
}

/** Calm Versus result for a row. */
export function rowResultText(result: VersusResult | null): string | null {
  if (result === null) return null;
  return result === 'win' ? en.progress.won : result === 'loss' ? en.progress.lost : en.progress.tie;
}
