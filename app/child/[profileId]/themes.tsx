import { RouteStub } from '@/ui/RouteStub';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function ThemePicker() {
  return <RouteStub route="/child/[profileId]/themes" />;
}
