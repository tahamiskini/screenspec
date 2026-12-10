import { Component, type ReactNode } from 'react';

interface Props {
  readonly name: string;
  /** When this changes (the node was edited), the boundary tries rendering again. */
  readonly resetKey: unknown;
  readonly children: ReactNode;
}

interface State {
  readonly error: Error | null;
  readonly resetKey: unknown;
}

/**
 * Shows an inline error when a component throws, instead of blanking the canvas. React error boundaries
 * can only be classes.
 */
export class NodeErrorBoundary extends Component<Props, State> {
  override state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey };
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="node-error" role="alert">
          {this.props.name} failed to render: {this.state.error.message}
        </div>
      );
    }
    return this.props.children;
  }
}
