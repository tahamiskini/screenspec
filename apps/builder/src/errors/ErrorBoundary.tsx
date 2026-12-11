import { Component, type ReactNode } from 'react';

interface Props {
  /** What to show instead of the children; `reset` clears the error and renders the children again. */
  readonly fallback: (error: Error, reset: () => void) => ReactNode;
  readonly children: ReactNode;
}

interface State {
  readonly error: Error | null;
}

/**
 * Catches errors thrown while rendering its children and shows `fallback` instead, so one failing panel
 * does not blank the page. React error boundaries can only be classes.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  reset = () => {
    this.setState({ error: null });
  };

  override render() {
    return this.state.error
      ? this.props.fallback(this.state.error, this.reset)
      : this.props.children;
  }
}
