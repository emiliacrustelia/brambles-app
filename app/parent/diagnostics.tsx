// Diagnostics (PLAN §6.13). Gated by app/parent/_layout.tsx.
import { DiagnosticsScreen } from '@/features/diagnostics/DiagnosticsScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function Diagnostics() {
  return <DiagnosticsScreen />;
}
