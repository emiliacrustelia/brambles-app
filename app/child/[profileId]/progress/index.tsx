// History (PLAN §8.2). Thin route: the list is src/features/progress.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { HistoryScreen } from '@/features/progress/HistoryScreen';
import { parseId } from '@/features/useLoad';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function History() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  const id = parseId(profileId);
  if (id === null) return <Redirect href="/" />;
  return (
    <HistoryScreen
      profileId={id}
      onBack={() => router.back()}
      onOpen={(gameId) =>
        router.push({ pathname: '/child/[profileId]/results/[gameId]', params: { profileId: String(id), gameId: String(gameId), from: 'history' } })
      }
    />
  );
}
