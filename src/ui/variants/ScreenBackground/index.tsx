import { useThemeControls } from '@/theme/useTheme';
import type { ScreenBackgroundProps, ScreenBackgroundRegistry } from '../types';
import { Grid } from './Grid';
import { PlainBackground } from './PlainBackground';
import { WobblyGrid } from './WobblyGrid';

export const SCREEN_BACKGROUNDS: ScreenBackgroundRegistry = {
  wobblyGrid: WobblyGrid,
  plain: PlainBackground,
  grid: Grid,
};

export function ScreenBackground({ forcePlain, children }: ScreenBackgroundProps) {
  const { theme, parentChrome } = useThemeControls();
  const Impl = SCREEN_BACKGROUNDS[forcePlain || parentChrome ? 'plain' : theme.variants.background];
  return <Impl>{children}</Impl>;
}
