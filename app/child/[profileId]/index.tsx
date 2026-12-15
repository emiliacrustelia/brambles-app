// Child home (§8.2). Progress, Fact maps and Themes buttons arrive with their screens.
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { useStore } from 'zustand';
import { Appearance } from 'react-native';
import { configKey } from '@/engine/config';
import { Screen } from '@/ui/primitives/Screen';
import { useServices } from '@/features/services';
import { appVersion } from '@/features/appVersion';
import { startSession } from '@/features/play/startSession';
import { ChildHome } from '@/features/setup/ChildHome';
import { parseId, useLoad } from '@/features/useLoad';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function ChildHomeScreen() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  const id = parseId(profileId);
  const services = useServices();
  const { repos, appStore } = services;
  const { data, loading } = useLoad(async () => {
    if (id === null) return null;
    const [profile, profiles, cards] = await Promise.all([
      repos.profiles.get(id),
      repos.profiles.list(),
      repos.cards.listForProfile(id),
    ]);
    if (!profile) return null;
    const withBest = await Promise.all(
      // The best under the current rules: a card saved before a RULES_VERSION bump keeps its old
      // key, but its new games use the current one (developer decision 2026-12-13).
      cards.map(async (card) => ({ card, best: await repos.queries.bestScore(id, configKey(card.config)) })),
    );
    return { profile, count: profiles.length, cards: withBest };
  });

  // Notices for this child show from the store and are dismissed on tap or when the screen loses
  // focus, so each shows once.
  const stored = useStore(appStore, (st) => st.notices);
  const mine = stored.filter((n) => n.profileId === id);
  useFocusEffect(
    useCallback(
      () => () => {
        const st = appStore.getState();
        st.notices.filter((n) => n.profileId === id).forEach((n) => st.dismissNotice(n.id));
      },
      [appStore, id],
    ),
  );

  if (id === null) return <Redirect href="/" />;
  if (loading) return <Screen>{null}</Screen>;
  if (data === null) return <Redirect href="/" />;

  return (
    <Screen scroll>
      <ChildHome
        profile={data.profile}
        cards={data.cards}
        notices={mine}
        onCloseNotice={(nid) => appStore.getState().dismissNotice(nid)}
        onProgress={() => router.push({ pathname: '/child/[profileId]/progress', params: { profileId: String(id) } })}
        onFactMaps={() => router.push({ pathname: '/child/[profileId]/progress/facts', params: { profileId: String(id) } })}
        onThemes={() => router.push({ pathname: '/child/[profileId]/themes', params: { profileId: String(id) } })}
        canSwitch={data.count >= 2}
        onPlay={async (card) => {
          appStore.getState().setActiveProfile(id);
          const gameId = await startSession(services, card, { appVersion: appVersion(), colorScheme: Appearance.getColorScheme() });
          router.push({ pathname: '/play/[gameId]', params: { gameId: String(gameId) } });
        }}
        onSwitch={() => router.replace('/')}
        onGrownUps={() => router.push({ pathname: '/gate', params: { returnTo: '/parent' } })}
      />
    </Screen>
  );
}
