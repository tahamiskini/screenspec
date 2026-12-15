import { useSyncExternalStore } from 'react';
import { PageMessage, ScreenView } from '../view/ScreenView.tsx';
import type { PreviewSource } from './preview-source.ts';
import { readScreen } from './read-screen.ts';

/**
 * The MCP App preview (ADR 33): shows the screen a `preview_screen` tool result carries, with the same
 * components as the live view. The host's theme colours the page around the screen, never the screen.
 */
export function PreviewApp({ source }: { source: PreviewSource }) {
  const { result, theme, error } = useSyncExternalStore(source.subscribe, source.getSnapshot);
  const screen = result && readScreen(result);

  return (
    <div
      data-theme={theme}
      className="data-[theme=dark]:bg-[#1c1b19] data-[theme=dark]:text-[#e8e6df]"
    >
      <PreviewBody
        {...(error !== undefined && { error })}
        {...(screen !== undefined && { screen })}
      />
    </div>
  );
}

function PreviewBody({
  error,
  screen,
}: {
  error?: string;
  screen?: ReturnType<typeof readScreen>;
}) {
  if (error !== undefined) {
    return <PageMessage title="Can’t connect to the host">{error}</PageMessage>;
  }
  if (!screen) {
    return <PageMessage>Waiting for the screen…</PageMessage>;
  }
  if (!screen.ok) {
    return <PageMessage title="Can’t show this screen">{screen.error}</PageMessage>;
  }
  const { name, spec } = screen.value;
  // Keyed, so a new screen or version starts from fresh state.
  return (
    <ScreenView key={`${name}@${screen.value.version}`} name={name} spec={spec} className="p-4" />
  );
}
