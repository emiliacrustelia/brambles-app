// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
//
// C7 (theme half): stored theme preference and the resolver signature (PLAN §9.4, A16, A35).
// Type-only. The resolver and ThemeProvider are implemented in step 03c.
import type { ReactNode } from 'react';
import type { ThemeId } from './themes';

/** `profile.theme_pref` (§7.1, §9.4): a ThemeId or 'auto'; 'auto' is the default (A35). */
export type ThemePref = ThemeId | 'auto';

/** `profile.light_theme` (§7.1, A35): the light theme Automatic uses; default 'sunnySquares'. */
export type LightThemeId = Exclude<ThemeId, 'lanternHour'>;

/** What `useColorScheme()` can return; unknown is treated as light (§9.4). */
export type ColorSchemeName = 'light' | 'dark' | null | undefined;

/**
 * §9.4 theme resolution. A fixed pref is used as it is; 'auto' gives `darkThemeId` when the
 * scheme is 'dark' and `lightTheme` otherwise. A resolved theme not in `available` (themes built
 * so far: Sunny Squares only until Lantern Hour ships in Increment 3) falls back to
 * `defaultThemeId`. The result is fixed from the 3-2-1 until results (A35) by the caller.
 */
export type ResolveTheme = (
  pref: ThemePref,
  lightTheme: LightThemeId,
  colorScheme: ColorSchemeName,
  available: readonly ThemeId[],
) => ThemeId;

/** `<ThemeProvider pref lightTheme>` in `child/[profileId]/_layout.tsx` (§9.4). */
export interface ThemeProviderProps {
  readonly pref: ThemePref;
  readonly lightTheme: LightThemeId;
  /** Parent routes force the `plain` background and no decorations (§9.4). */
  readonly parentChrome?: boolean;
  readonly children: ReactNode;
}
