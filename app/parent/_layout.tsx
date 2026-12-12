// Gate guard (A15, A39; PLAN §6.6): locked → /gate with returnTo. Re-checks on focus and when the
// idle timer expires. Leaving parent/* locks again (the layout unmounts). AppState background
// locks through bindGateToAppState at startup (src/features/startup/startup.ts); this layout
// re-renders when the lock clears `gateUnlockedUntil`.
import { Redirect, Stack, useFocusEffect, usePathname } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useStore } from 'zustand';
import { useServices } from '@/features/services';
import { onProfileThemeSaved } from '@/features/themes/themeSync';
import { useLoad } from '@/features/useLoad';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { defaultThemeId } from '@/theme/themes';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function ParentLayout() {
  const { appStore, wallClock, repos } = useServices();
  // Parent routes use the current child's resolved theme with a plain background and no
  // decorations (§9.4). Without a current child they stay on the default theme.
  const activeId = useStore(appStore, (s) => s.activeProfileId);
  const { data: active, reload } = useLoad(async () => (activeId === null ? null : repos.profiles.get(activeId)));
  useEffect(() => onProfileThemeSaved(reload), [reload]);
  // The loader reads `activeId`; load again when the current child changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => reload(), [activeId]);
  const pathname = usePathname();
  const until = useStore(appStore, (s) => s.gateUnlockedUntil);
  const [, recheck] = useState(0);
  const unlocked = appStore.getState().isUnlocked();

  // Leaving parent/* locks, including a push into the child area (the theme picker): Back from
  // there then lands on the gate, not on an unlocked parent screen (A15).
  const inParent = pathname === '/parent' || pathname.startsWith('/parent/');
  useEffect(() => {
    if (!inParent) appStore.getState().lock();
  }, [inParent, appStore]);
  useEffect(() => {
    return () => appStore.getState().lock();
  }, [appStore]);

  // Re-check on focus.
  useFocusEffect(
    useCallback(() => {
      if (!appStore.getState().isUnlocked()) recheck((n) => n + 1);
      else appStore.getState().touch();
    }, [appStore]),
  );

  // Idle timer: re-check when the unlock is due to expire.
  useEffect(() => {
    if (until === null) return;
    const id = setTimeout(
      () => {
        if (!appStore.getState().isUnlocked()) appStore.getState().lock();
        recheck((n) => n + 1);
      },
      Math.max(0, until - wallClock.now()) + 20,
    );
    return () => clearTimeout(id);
  }, [until, appStore, wallClock]);

  if (!unlocked && inParent) {
    return <Redirect href={{ pathname: '/gate', params: { returnTo: pathname } }} />;
  }
  return (
    <View style={{ flex: 1 }} onTouchStartCapture={() => appStore.getState().touch()}>
      <ThemeProvider pref={active?.themePref ?? defaultThemeId} lightTheme={active?.lightTheme ?? 'sunnySquares'} parentChrome>
        <Stack screenOptions={{ headerShown: false }} />
      </ThemeProvider>
    </View>
  );
}
