import { useTheme } from '@/theme/useTheme';
import type { KeyProps, KeyRegistry } from '../types';
import { ChunkyRoundedKey } from './ChunkyRoundedKey';
import { CircleKey, PebbleKey, SquareKey } from './ShapedKeys';

export const KEYS: KeyRegistry = {
  chunkyRounded: ChunkyRoundedKey,
  square: SquareKey,
  pebble: PebbleKey,
  circle: CircleKey,
};

export function Key(props: KeyProps) {
  const Impl = KEYS[useTheme().variants.keyShape];
  return <Impl {...props} />;
}
