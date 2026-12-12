// Play (PLAN §6.6, §8.2): countdown, answering, feedback and pause are states of one screen.
// The logic lives in src/features/play/PlayScreen.tsx. Changes here need `human-reviewed`.
import { Redirect, useLocalSearchParams } from 'expo-router';
import { PlayScreen } from '@/features/play/PlayScreen';
import { parseId } from '@/features/useLoad';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function Play() {
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  const id = parseId(gameId);
  if (id === null) return <Redirect href="/" />;
  return <PlayScreen gameId={id} />;
}
