// Answer entry rules (PLAN §2.1) for the static preview and component tests. Day 4 replaces the
// preview's use with the engine's entry events; these mirror the same rules.
import type { Digit } from '@/engine/game/types';

export const MAX_ENTRY_DIGITS = 3;

/** At most 3 digits; a leading 0 is replaced by the next digit. */
export function applyDigit(entry: string, digit: Digit): string {
  if (entry === '0') return String(digit);
  if (entry.length >= MAX_ENTRY_DIGITS) return entry;
  return entry + digit;
}

/** ⌫ on an empty entry is a no-op. */
export function applyBackspace(entry: string): string {
  return entry.slice(0, -1);
}

/** ✓ is disabled while the entry is empty. */
export function canSubmit(entry: string): boolean {
  return entry.length > 0;
}
