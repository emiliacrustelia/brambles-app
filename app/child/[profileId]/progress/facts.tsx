// Fact maps (PLAN §8.2). Thin route: the screen is src/features/factMaps.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import type { Op } from '@/engine/game/types';
import { FactMapsScreen } from '@/features/factMaps/FactMapsScreen';
import { parseId } from '@/features/useLoad';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

const OPS: readonly Op[] = ['add', 'sub', 'mul', 'div'];

export default function FactMaps() {
  const { profileId, op } = useLocalSearchParams<{ profileId: string; op?: string }>();
  const id = parseId(profileId);
  if (id === null) return <Redirect href="/" />;
  const initialOp = OPS.find((o) => o === op) ?? 'add'; // an invalid op falls back (docs/ROUTES.md)
  return <FactMapsScreen profileId={id} initialOp={initialOp} onBack={() => router.back()} />;
}
