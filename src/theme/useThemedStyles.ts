import { StyleSheet } from 'react-native';
import type { Theme, ThemeId } from './themes';
import { useTheme } from './useTheme';

const caches = new WeakMap<object, Map<ThemeId, unknown>>();

/**
 * Memoises one StyleSheet per (factory, theme id) (§9.4). Pass a module-level factory, so the
 * sheet is built once per theme and never again.
 */
export function useThemedStyles<T extends Record<string, object>>(factory: (theme: Theme) => T): T {
  const theme = useTheme();
  let perTheme = caches.get(factory);
  if (!perTheme) {
    perTheme = new Map();
    caches.set(factory, perTheme);
  }
  let sheet = perTheme.get(theme.id) as T | undefined;
  if (!sheet) {
    sheet = StyleSheet.create(factory(theme));
    perTheme.set(theme.id, sheet);
  }
  return sheet;
}
