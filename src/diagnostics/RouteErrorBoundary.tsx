// The `ErrorBoundary` every expo-router route exports (C11 v4, PLAN §6.13):
//   export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';
// It records RENDER_ERROR once, with the route template only (parameters stripped), never
// `Error.message`, and shows the calm fallback with a way back to `/`.
import { router, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { ErrorFallback } from './ErrorFallback';
import { getDiagnostics } from './recorder';

export interface RouteErrorBoundaryProps {
  readonly error: Error;
  readonly retry: () => Promise<void>;
}

function useTemplate(): string | undefined {
  try {
    // Segments are already a template: ['child', '[profileId]', 'results'].
    return '/' + (useSegments() as string[]).join('/');
  } catch {
    return undefined;
  }
}

export function RouteErrorBoundary({ error, retry }: RouteErrorBoundaryProps) {
  const route = useTemplate();
  useEffect(() => {
    try {
      getDiagnostics()?.recordError(error, { code: 'RENDER_ERROR', site: 'route', source: 'boundary', route });
    } catch {
      // Never throws from a boundary.
    }
  }, [error, route]);
  return (
    <ErrorFallback
      onRetry={() => void retry().catch(() => undefined)}
      onHome={() => {
        try {
          router.replace('/');
        } catch {
          // Nothing else to do.
        }
      }}
    />
  );
}
