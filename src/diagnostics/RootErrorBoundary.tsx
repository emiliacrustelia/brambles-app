// The root error boundary (PLAN §6.13): wraps the whole tree in app/_layout.tsx, so a render error
// in startup or a provider still shows the calm fallback. Records RENDER_ERROR once, code only.
import { Component, type ReactNode } from 'react';
import { ErrorFallback } from './ErrorFallback';
import { getDiagnostics } from './recorder';

interface State {
  readonly failed: boolean;
}

export class RootErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  // The component stack in `info` is deliberately not read: only the error's frames are kept.
  componentDidCatch(error: unknown): void {
    try {
      getDiagnostics()?.recordError(error, { code: 'RENDER_ERROR', site: 'root', source: 'boundary', route: '/' });
    } catch {
      // Never throws from a boundary.
    }
  }

  render() {
    if (this.state.failed) return <ErrorFallback onRetry={() => this.setState({ failed: false })} />;
    return this.props.children;
  }
}
