// Game setup (§8.2). New cards default to Practice focus Gentle (§4.5); Increment 1 cards keep 'off'.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Appearance } from 'react-native';
import { Screen } from '@/ui/primitives/Screen';
import { useServices } from '@/features/services';
import { appVersion } from '@/features/appVersion';
import { startSession } from '@/features/play/startSession';
import { saveCard } from '@/features/setup/saveAndStart';
import { SetupForm } from '@/features/setup/SetupForm';
import { parseId, useLoad } from '@/features/useLoad';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function Setup() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  const id = parseId(profileId);
  const services = useServices();
  const { repos } = services;
  const { data: profile, loading } = useLoad(async () => (id === null ? null : repos.profiles.get(id)));
  const [screenReaderOn, setScreenReaderOn] = useState(false);

  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((on) => live && setScreenReaderOn(on));
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReaderOn);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);

  const loadBest = useCallback(
    (key: string) => (id === null ? Promise.resolve(null) : repos.queries.bestScore(id, key)),
    [id, repos],
  );

  if (id === null) return <Redirect href="/" />;
  if (loading) return <Screen plain>{null}</Screen>;
  if (profile === null) return <Redirect href="/" />;

  return (
    <Screen plain scroll>
      <SetupForm
        nickname={profile.nickname}
        screenReaderOn={screenReaderOn}
        loadBest={loadBest}
        onSave={async (config) => {
          await saveCard(repos, profile.id, config);
          router.replace('/parent');
        }}
        onStart={async (config) => {
          const card = await saveCard(repos, profile.id, config);
          const gameId = await startSession(services, card, { appVersion: appVersion(), colorScheme: Appearance.getColorScheme() });
          router.replace({ pathname: '/play/[gameId]', params: { gameId: String(gameId) } });
        }}
      />
    </Screen>
  );
}
