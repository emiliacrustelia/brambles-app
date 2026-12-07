// Gate guard (A15, A39; PLAN §6.6): locked → /gate with returnTo. Re-checks on focus and when the
// idle timer expires. Leaving parent/* locks again (the layout unmounts).
import { Redirect, Stack, useFocusEffect, usePathname } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { useStore } from 'zustand';
import { getServices } from '@/features/_placeholders/services';
import type { AppStateStatus } from '@/platform/types';
import { bindGateToAppState } from '@/state/appStore';

export default function ParentLayout() {
  const { appStore, wallClock } = getServices();
  const pathname = usePathname();
  const until = useStore(appStore, (s) => s.gateUnlockedUntil);
  const [, recheck] = useState(0);
  const unlocked = appStore.getState().isUnlocked();

  // AppState background → lock (A15).
  useEffect(() => {
    return bindGateToAppState(appStore, {
      current: () => (AppState.currentState ?? 'unknown') as AppStateStatus,
      subscribe: (l) => {
        const sub = AppState.addEventListener('change', l);
        return () => sub.remove();
      },
    });
  }, [appStore]);

  // Leaving parent/* locks.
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

  if (!unlocked) {
    return <Redirect href={{ pathname: '/gate', params: { returnTo: pathname } }} />;
  }
  return (
    <View style={{ flex: 1 }} onTouchStartCapture={() => appStore.getState().touch()}>
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}
