import type { App } from '@modelcontextprotocol/ext-apps';
import type { ToolResult } from './read-screen.ts';

/** What the host has told the preview so far. */
export interface PreviewState {
  /** The latest tool result, once there is one. */
  readonly result?: ToolResult;
  /** The host's colour theme, for the page around the screen only. */
  readonly theme?: 'light' | 'dark';
  /** Why the connection to the host failed. */
  readonly error?: string;
}

/** The preview's boundary with the host: a store React reads with `useSyncExternalStore`. */
export interface PreviewSource {
  subscribe(listener: () => void): () => void;
  getSnapshot(): PreviewState;
}

/** A source plus the setters its owner uses. Tests drive these in place of a host. */
export interface PreviewControls extends PreviewSource {
  setResult(result: ToolResult): void;
  setTheme(theme: 'light' | 'dark' | undefined): void;
  setError(message: string): void;
}

/** A source with no host behind it yet. */
export function createPreviewSource(): PreviewControls {
  let state: PreviewState = {};
  const listeners = new Set<() => void>();
  const update = (next: PreviewState) => {
    state = next;
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    setResult: (result) => update({ ...state, result }),
    setTheme: (theme) => {
      const { theme: _previous, ...rest } = state;
      update(theme ? { ...rest, theme } : rest);
    },
    setError: (error) => update({ ...state, error }),
  };
}

/**
 * Connects the app to the host and feeds what it sends into a source. The listeners are added before
 * `connect`, so a result sent right after the handshake is not missed.
 */
export function connectPreview(app: App): PreviewSource {
  const source = createPreviewSource();
  app.addEventListener('toolresult', (result) => source.setResult(result));
  app.addEventListener('hostcontextchanged', (context) => {
    if (context.theme) source.setTheme(context.theme);
  });
  app.connect().then(
    () => source.setTheme(app.getHostContext()?.theme),
    (error: unknown) => source.setError(error instanceof Error ? error.message : String(error)),
  );
  return source;
}
