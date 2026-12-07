import { useThemeControls } from '@/theme/useTheme';
import type { DecorationsProps, DecorationsRegistry } from '../types';
import { Doodles } from './Doodles';

const None = () => null;

export const DECORATIONS: DecorationsRegistry = { doodles: Doodles, none: None };

/** Parent routes get no decorations (§9.4). */
export function Decorations(props: DecorationsProps) {
  const { theme, parentChrome } = useThemeControls();
  const Impl = DECORATIONS[parentChrome ? 'none' : theme.variants.decoration];
  return <Impl {...props} />;
}
