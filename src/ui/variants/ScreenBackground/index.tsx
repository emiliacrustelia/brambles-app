import { useThemeControls } from '@/theme/useTheme';
import { placeholders } from '../placeholders';
import type { ScreenBackgroundProps, ScreenBackgroundRegistry } from '../types';
import { PlainBackground } from './PlainBackground';
import { WobblyGrid } from './WobblyGrid';

// `grid` (Squared Paper, Lantern Hour) arrives in Increment 3.
export const SCREEN_BACKGROUNDS: ScreenBackgroundRegistry = {
  wobblyGrid: WobblyGrid,
  plain: PlainBackground,
  grid: WobblyGrid,
};
export const SCREEN_BACKGROUND_PLACEHOLDERS = placeholders('ScreenBackground', ['grid']);

export function ScreenBackground({ forcePlain, children }: ScreenBackgroundProps) {
  const { theme, parentChrome } = useThemeControls();
  const Impl = SCREEN_BACKGROUNDS[forcePlain || parentChrome ? 'plain' : theme.variants.background];
  return <Impl>{children}</Impl>;
}
