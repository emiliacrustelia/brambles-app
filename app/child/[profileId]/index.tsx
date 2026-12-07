// Child home (§8.2). Progress, Fact maps and Themes buttons arrive with their screens.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/features/_placeholders/ui';
import { getServices } from '@/features/_placeholders/services';
import { appVersion } from '@/features/appVersion';
import { startCard } from '@/features/setup/saveAndStart';
import { ChildHome } from '@/features/setup/ChildHome';
import { parseId, useLoad } from '@/features/useLoad';

export default function ChildHomeScreen() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  const id = parseId(profileId);
  const { repos, appStore } = getServices();
  const { data, loading } = useLoad(async () => {
    if (id === null) return null;
    const [profile, profiles, cards] = await Promise.all([
      repos.profiles.get(id),
      repos.profiles.list(),
      repos.cards.listForProfile(id),
    ]);
    if (!profile) return null;
    const withBest = await Promise.all(
      cards.map(async (card) => ({ card, best: await repos.queries.bestScore(id, card.configKey) })),
    );
    return { profile, count: profiles.length, cards: withBest };
  });

  if (id === null) return <Redirect href="/" />;
  if (loading) return <Screen>{null}</Screen>;
  if (data === null) return <Redirect href="/" />;

  return (
    <Screen>
      <ChildHome
        profile={data.profile}
        cards={data.cards}
        canSwitch={data.count >= 2}
        onPlay={async (card) => {
          appStore.getState().setActiveProfile(id);
          const gameId = await startCard(repos, card, appVersion());
          router.push({ pathname: '/play/[gameId]', params: { gameId: String(gameId) } });
        }}
        onSwitch={() => router.replace('/')}
        onGrownUps={() => router.push({ pathname: '/gate', params: { returnTo: '/parent' } })}
      />
    </Screen>
  );
}
