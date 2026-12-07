// Game setup (§8.2). Practice focus is hidden in Increment 1: cards are saved with focus 'off'.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { Screen } from '@/features/_placeholders/ui';
import { getServices } from '@/features/_placeholders/services';
import { appVersion } from '@/features/appVersion';
import { saveCard, startCard } from '@/features/setup/saveAndStart';
import { SetupForm } from '@/features/setup/SetupForm';
import { parseId, useLoad } from '@/features/useLoad';

export default function Setup() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  const id = parseId(profileId);
  const { repos } = getServices();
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
  if (loading) return <Screen>{null}</Screen>;
  if (profile === null) return <Redirect href="/" />;

  return (
    <Screen>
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
          const gameId = await startCard(repos, card, appVersion());
          router.replace({ pathname: '/play/[gameId]', params: { gameId: String(gameId) } });
        }}
      />
    </Screen>
  );
}
