// ThemeProvider (PLAN §9.4, A35): resolves the theme once from the stored preference and the device
// appearance, and can freeze it from the 3-2-1 countdown until results so a change of device
// appearance cannot swap the timer or keypad mid-game.
import { createContext, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';
import { BUILT_THEMES, resolveTheme } from './resolveTheme';
import { getTheme, type Theme, type ThemeId } from './themes';
import type { ThemeProviderProps } from './types';

export interface ThemeContextValue {
  readonly theme: Theme;
  /** Parent routes force the plain background and no decorations (§9.4). */
  readonly parentChrome: boolean;
  readonly locked: boolean;
  /** Freeze the current theme until `unlockTheme` (call at the 3-2-1; A35). */
  readonly lockTheme: () => void;
  readonly unlockTheme: () => void;
}

const noop = () => undefined;

/** Default (no provider): Sunny Squares, so primitives and tests render without wrapping. */
export const ThemeContext = createContext<ThemeContextValue>({
  theme: getTheme(undefined),
  parentChrome: false,
  locked: false,
  lockTheme: noop,
  unlockTheme: noop,
});

export function ThemeProvider({ pref, lightTheme, parentChrome = false, children }: ThemeProviderProps) {
  const scheme = useColorScheme();
  const [frozen, setFrozen] = useState<ThemeId | null>(null);
  const live = resolveTheme(pref, lightTheme, scheme, BUILT_THEMES);
  const id = frozen ?? live;

  // `lockTheme` keeps one identity and reads the live theme from a ref, so a lock taken later can
  // only freeze the theme that is on screen, never a newer one (A35).
  const liveRef = useRef(live);
  useLayoutEffect(() => {
    liveRef.current = live;
  }, [live]);
  const lockTheme = useCallback(() => setFrozen((f) => f ?? liveRef.current), []);
  const unlockTheme = useCallback(() => setFrozen(null), []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme: getTheme(id), parentChrome, locked: frozen !== null, lockTheme, unlockTheme }),
    [id, parentChrome, frozen, lockTheme, unlockTheme],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
