// Results (PLAN §8.2). Thin route: the screen is src/features/results. Play replaces itself with this
// route, so Done goes home (§6.6); `from=history` shows Back only.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/ui/primitives/Screen';
import { playAgain, ResultsScreen } from '@/features/results/ResultsScreen';
import { useServices } from '@/features/services';
import { parseId, useLoad } from '@/features/useLoad';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function Results() {
  const { profileId, gameId, from } = useLocalSearchParams<{ profileId: string; gameId: string; from?: string }>();
  const pid = parseId(profileId);
  const gid = parseId(gameId);
  const services = useServices();
  const { data: game, loading } = useLoad(async () => (gid === null ? null : services.repos.games.get(gid)));

  if (pid === null || gid === null) return <Redirect href="/" />;
  if (loading) return <Screen>{null}</Screen>;
  if (game === null || game.profileId !== pid) return <Redirect href="/" />;

  return (
    <ResultsScreen
      game={game}
      fromHistory={from === 'history'}
      onBack={() => router.back()}
      onDone={() => router.replace({ pathname: '/child/[profileId]', params: { profileId: String(pid) } })}
      // Opens the map on this game's first operation (docs/ROUTES.md `op?`), not always on +.
      onFactMap={() =>
        router.push({ pathname: '/child/[profileId]/progress/facts', params: { profileId: String(pid), op: game.config.ops[0] } })
      }
      onPlayAgain={async (cardId) => {
        const id = await playAgain(services, cardId);
        if (id !== null) router.replace({ pathname: '/play/[gameId]', params: { gameId: String(id) } });
      }}
    />
  );
}
