import { useTheme } from '@/theme/useTheme';
import { placeholders } from '../placeholders';
import type { KeyProps, KeyRegistry } from '../types';
import { ChunkyRoundedKey } from './ChunkyRoundedKey';

// square, pebble and circle keys arrive in Increment 3.
export const KEYS: KeyRegistry = {
  chunkyRounded: ChunkyRoundedKey,
  square: ChunkyRoundedKey,
  pebble: ChunkyRoundedKey,
  circle: ChunkyRoundedKey,
};
export const KEY_PLACEHOLDERS = placeholders('Key', ['square', 'pebble', 'circle']);

export function Key(props: KeyProps) {
  const Impl = KEYS[useTheme().variants.keyShape];
  return <Impl {...props} />;
}
