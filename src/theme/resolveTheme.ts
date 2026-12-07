// C7 resolver (PLAN §9.4, A16, A35). Until the other themes ship (Increment 3) any theme that is
// not built resolves to Sunny Squares.
import { darkThemeId, defaultThemeId, type ThemeId } from './themes';
import type { ResolveTheme } from './types';

/** Themes built so far. Increment 3 adds the rest; nothing else changes. */
export const BUILT_THEMES: readonly ThemeId[] = ['sunnySquares'];

export const resolveTheme: ResolveTheme = (pref, lightTheme, colorScheme, available) => {
  const wanted: ThemeId = pref === 'auto' ? (colorScheme === 'dark' ? darkThemeId : lightTheme) : pref;
  return available.includes(wanted) ? wanted : defaultThemeId;
};
