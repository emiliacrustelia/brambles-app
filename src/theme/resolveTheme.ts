// C7 resolver (PLAN §9.4, A16, A35). All four themes are built (Increment 3): Automatic gives
// Lantern Hour in dark and the profile's light theme in light or unknown; a fixed theme is used as
// it is. A theme not in `available` still falls back to Sunny Squares.
import { darkThemeId, defaultThemeId, themeOrder, type ThemeId } from './themes';
import type { ResolveTheme } from './types';

/** Themes built so far: all four. */
export const BUILT_THEMES: readonly ThemeId[] = themeOrder;

export const resolveTheme: ResolveTheme = (pref, lightTheme, colorScheme, available) => {
  const wanted: ThemeId = pref === 'auto' ? (colorScheme === 'dark' ? darkThemeId : lightTheme) : pref;
  return available.includes(wanted) ? wanted : defaultThemeId;
};
