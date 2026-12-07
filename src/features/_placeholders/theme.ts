// PLACEHOLDER for 03c's useTheme (deleted at merge). Sunny Squares only.
import { defaultThemeId, themes, type Theme } from '@/theme/themes';

export function useTheme(): Theme {
  return themes[defaultThemeId];
}
