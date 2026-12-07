import { useContext } from 'react';
import { ThemeContext, type ThemeContextValue } from './ThemeProvider';
import type { Theme } from './themes';

/** The active theme's tokens. Every visual value comes from here (§9.1). */
export function useTheme(): Theme {
  return useContext(ThemeContext).theme;
}

/** Lock/unlock and parent-chrome flags (A35, §9.4). */
export function useThemeControls(): ThemeContextValue {
  return useContext(ThemeContext);
}
